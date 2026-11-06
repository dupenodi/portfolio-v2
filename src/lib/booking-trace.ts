import { z } from "zod";
import { adminDb, supabaseConfigured } from "./supabase";

export const tracePayloadSchema = z.object({
  sessionId: z.string().max(120).optional(),
  fingerprint: z.string().max(120).optional(),
  stage: z.enum(["view", "intake", "confirmed", "confirmed_extra", "webhook"]),
  provider: z.string().max(40).optional(),
  bookingUid: z.string().max(200).optional(),
  name: z.string().max(200).optional(),
  email: z.string().max(200).optional(),
  company: z.string().max(200).optional(),
  role: z.string().max(200).optional(),
  linkedin: z.string().max(500).optional(),
  phone: z.string().max(100).optional(),
  topic: z.string().max(300).optional(),
  notes: z.string().max(4000).optional(),
  honeypot: z.string().max(500).optional(),
  referrer: z.string().max(1000).optional(),
  client: z
    .object({
      browserTimezone: z.string().max(120).optional(),
      tzOffsetMinutes: z.number().optional(),
      languages: z.array(z.string().max(40)).max(20).optional(),
      platform: z.string().max(120).optional(),
      gpu: z.string().max(300).optional(),
      screen: z.string().max(100).optional(),
      viewport: z.string().max(100).optional(),
      cores: z.number().int().optional(),
      memory: z.number().optional(),
      touchPoints: z.number().int().optional(),
      webdriver: z.boolean().optional(),
      canvasHash: z.string().max(120).optional(),
      audioHash: z.string().max(120).optional(),
      connection: z.record(z.string(), z.unknown()).optional(),
      uaData: z.record(z.string(), z.unknown()).optional(),
      storageIds: z.record(z.string(), z.string()).optional(),
    })
    .optional(),
  behavior: z
    .object({
      durationMs: z.number().int().optional(),
      keystrokes: z.number().int().optional(),
      pastes: z.number().int().optional(),
      pointerMoves: z.number().int().optional(),
      tabSwitches: z.number().int().optional(),
      fieldStats: z.record(z.string(), z.object({ keys: z.number(), pastes: z.number(), focusMs: z.number() })).optional(),
    })
    .optional(),
  queryParams: z.record(z.string(), z.string()).optional(),
});

export type TracePayload = z.infer<typeof tracePayloadSchema>;

function decodeHeader(val: string | null) {
  if (!val) return null;
  try {
    return decodeURIComponent(val);
  } catch {
    return val;
  }
}

export function extractRequestNetwork(req: Request) {
  const h = req.headers;
  const forwarded = h.get("x-forwarded-for");
  const ip =
    h.get("cf-connecting-ip")?.trim() ||
    h.get("x-real-ip")?.trim() ||
    forwarded?.split(",")[0]?.trim() ||
    null;

  const country = h.get("x-vercel-ip-country") || h.get("cf-ipcountry") || null;
  const region = decodeHeader(h.get("x-vercel-ip-country-region") || h.get("cf-region"));
  const city = decodeHeader(h.get("x-vercel-ip-city") || h.get("cf-ipcity"));
  const latitude = h.get("x-vercel-ip-latitude") || h.get("cf-iplatitude") || null;
  const longitude = h.get("x-vercel-ip-longitude") || h.get("cf-iplongitude") || null;
  const ipTimezone = h.get("x-vercel-ip-timezone") || h.get("cf-timezone") || null;
  const asn = h.get("x-vercel-ip-as-number") || h.get("cf-asn") || null;

  const headersSnapshot: Record<string, string> = {};
  for (const key of [
    "user-agent",
    "accept-language",
    "sec-ch-ua",
    "sec-ch-ua-platform",
    "sec-ch-ua-mobile",
    "sec-fetch-site",
    "sec-fetch-mode",
    "referer",
    "x-forwarded-for",
    "cf-ray",
    "x-vercel-id",
  ]) {
    const val = h.get(key);
    if (val) headersSnapshot[key] = val;
  }

  return {
    ip,
    country,
    region,
    city,
    latitude,
    longitude,
    ipTimezone,
    asn,
    userAgent: h.get("user-agent") || null,
    headerReferer: h.get("referer") || null,
    headersSnapshot,
  };
}

// Fast lookup of ISP / Organization / VPN-hosting hints for public IPs when headers don't include full ISP names.
async function enrichIp(ip: string | null) {
  if (!ip || ip === "127.0.0.1" || ip === "::1" || ip.startsWith("192.168.") || ip.startsWith("10.")) {
    return null;
  }
  try {
    const res = await fetch(`https://ipwho.is/${encodeURIComponent(ip)}`, {
      signal: AbortSignal.timeout(2500),
      headers: { Accept: "application/json" },
    });
    if (!res.ok) return null;
    const data = (await res.json()) as Record<string, unknown>;
    if (!data || data.success === false) return null;
    return data;
  } catch {
    return null;
  }
}

function normalizeTz(tz: string | null | undefined) {
  if (!tz) return "";
  return tz.trim().toLowerCase().replace("asia/calcutta", "asia/kolkata");
}

export function computeFlags(
  payload: TracePayload,
  net: { ipTimezone: string | null; userAgent: string | null },
) {
  const flags: string[] = [];

  if (payload.honeypot && payload.honeypot.trim().length > 0) {
    flags.push("honeypot_filled");
  }

  if (payload.client?.webdriver) {
    flags.push("webdriver");
  }

  const gpu = (payload.client?.gpu || "").toLowerCase();
  if (gpu && (gpu.includes("swiftshader") || gpu.includes("llvmpipe") || gpu.includes("headless") || gpu.includes("virtualbox") || gpu.includes("vmware"))) {
    flags.push("headless_or_vm_gpu");
  }

  const ua = (net.userAgent || "").toLowerCase();
  if (ua.includes("headless") || ua.includes("python") || ua.includes("curl") || ua.includes("playwright") || ua.includes("puppeteer") || ua.includes("selenium")) {
    flags.push("bot_user_agent");
  }

  const ipTz = normalizeTz(net.ipTimezone);
  const browserTz = normalizeTz(payload.client?.browserTimezone);
  if (ipTz && browserTz && ipTz !== browserTz) {
    flags.push(`vpn_tz_mismatch (${net.ipTimezone} vs ${payload.client?.browserTimezone})`);
  }

  if (payload.stage === "intake" || payload.stage === "confirmed_extra") {
    const dur = payload.behavior?.durationMs ?? 0;
    const keys = payload.behavior?.keystrokes ?? 0;
    const pastes = payload.behavior?.pastes ?? 0;
    const moves = payload.behavior?.pointerMoves ?? 0;

    if (dur > 0 && dur < 2500) {
      flags.push("fast_submit");
    }
    if (keys === 0 && pastes > 0) {
      flags.push("all_pasted_no_typing");
    } else if (pastes >= 3) {
      flags.push("heavy_paste");
    }
    if (moves === 0 && keys === 0) {
      flags.push("no_human_interaction");
    }
  }

  return flags;
}

export async function recordBookingTrace(req: Request, payload: TracePayload) {
  const net = extractRequestNetwork(req);
  const ipInfo = await enrichIp(net.ip);

  const conn = (ipInfo?.connection ?? null) as Record<string, unknown> | null;
  const tzObj = (ipInfo?.timezone ?? null) as Record<string, unknown> | null;

  const country = net.country || (typeof ipInfo?.country_code === "string" ? ipInfo.country_code : null);
  const region = net.region || (typeof ipInfo?.region === "string" ? ipInfo.region : null);
  const city = net.city || (typeof ipInfo?.city === "string" ? ipInfo.city : null);
  const latitude = net.latitude || (ipInfo?.latitude != null ? String(ipInfo.latitude) : null);
  const longitude = net.longitude || (ipInfo?.longitude != null ? String(ipInfo.longitude) : null);
  const ipTimezone = net.ipTimezone || (typeof tzObj?.id === "string" ? tzObj.id : null);

  const ispParts = [
    net.asn ? `AS${String(net.asn).replace(/^AS/i, "")}` : conn?.asn ? `AS${conn.asn}` : null,
    typeof conn?.org === "string" && conn.org ? conn.org : null,
    typeof conn?.isp === "string" && conn.isp && conn.isp !== conn?.org ? conn.isp : null,
  ].filter(Boolean);
  const asnSummary = ispParts.join(" · ") || net.asn || null;

  const flags = computeFlags(payload, { ipTimezone, userAgent: net.userAgent });

  const row = {
    session_id: payload.sessionId || null,
    fingerprint: payload.fingerprint || null,
    stage: payload.stage,
    provider: payload.provider || null,
    booking_uid: payload.bookingUid || null,
    name: payload.name || null,
    email: payload.email || null,
    company: payload.company || null,
    role: payload.role || null,
    linkedin: payload.linkedin || null,
    phone: payload.phone || null,
    topic: payload.topic || null,
    notes: payload.notes || null,
    honeypot: payload.honeypot || null,
    ip: net.ip,
    country,
    region,
    city,
    latitude,
    longitude,
    ip_timezone: ipTimezone,
    asn: asnSummary,
    user_agent: net.userAgent,
    referrer: payload.referrer || net.headerReferer || null,
    browser_timezone: payload.client?.browserTimezone || null,
    languages: payload.client?.languages ?? [],
    platform: payload.client?.platform || null,
    gpu: payload.client?.gpu || null,
    screen: payload.client?.screen || null,
    cores: payload.client?.cores ?? null,
    memory: payload.client?.memory ?? null,
    webdriver: payload.client?.webdriver ?? null,
    duration_ms: payload.behavior?.durationMs ?? null,
    keystrokes: payload.behavior?.keystrokes ?? null,
    pastes: payload.behavior?.pastes ?? null,
    pointer_moves: payload.behavior?.pointerMoves ?? null,
    flags,
    raw: {
      headers: net.headersSnapshot,
      ipInfo,
      client: payload.client ?? null,
      behavior: payload.behavior ?? null,
      queryParams: payload.queryParams ?? null,
    },
  };

  console.info("[booking-trace]", JSON.stringify({
    stage: row.stage,
    provider: row.provider,
    booking_uid: row.booking_uid,
    email: row.email,
    name: row.name,
    ip: row.ip,
    location: [row.city, row.region, row.country].filter(Boolean).join(", "),
    asn: row.asn,
    ip_tz: row.ip_timezone,
    browser_tz: row.browser_timezone,
    gpu: row.gpu,
    fingerprint: row.fingerprint,
    flags: row.flags,
  }));

  if (supabaseConfigured() && process.env.SUPABASE_SECRET_KEY) {
    try {
      const { data, error } = await adminDb().from("booking_traces").insert(row).select("id").single();
      if (error) {
        console.error("[booking-trace] supabase insert error:", error.message);
      } else {
        return { id: data?.id ?? null };
      }
    } catch (err) {
      console.error("[booking-trace] supabase error:", err);
    }
  }

  return { id: null };
}
