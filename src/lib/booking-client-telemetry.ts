"use client";

export type ClientEnvironment = {
  browserTimezone?: string;
  tzOffsetMinutes?: number;
  languages?: string[];
  platform?: string;
  gpu?: string;
  screen?: string;
  viewport?: string;
  cores?: number;
  memory?: number;
  touchPoints?: number;
  webdriver?: boolean;
  canvasHash?: string;
  audioHash?: string;
  connection?: Record<string, unknown>;
  uaData?: Record<string, unknown>;
  storageIds?: Record<string, string>;
};

export function nowMs() {
  return performance.now();
}

export function navigateTo(url: string) {
  window.location.assign(url);
}

async function sha256Short(input: string): Promise<string> {
  try {
    const buf = new TextEncoder().encode(input);
    const digest = await crypto.subtle.digest("SHA-256", buf);
    return Array.from(new Uint8Array(digest))
      .slice(0, 8)
      .map((b) => b.toString(16).padStart(2, "0"))
      .join("");
  } catch {
    let h = 2166136261;
    for (let i = 0; i < input.length; i++) {
      h ^= input.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return (h >>> 0).toString(16);
  }
}

function getGpuInfo(): string {
  try {
    const canvas = document.createElement("canvas");
    const gl =
      (canvas.getContext("webgl") as WebGLRenderingContext | null) ||
      (canvas.getContext("experimental-webgl") as WebGLRenderingContext | null);
    if (!gl) return "none";
    const dbg = gl.getExtension("WEBGL_debug_renderer_info");
    if (!dbg) return gl.getParameter(gl.RENDERER) || "webgl";
    const vendor = gl.getParameter(dbg.UNMASKED_VENDOR_WEBGL) || "";
    const renderer = gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) || "";
    return [vendor, renderer].filter(Boolean).join(" / ");
  } catch {
    return "unknown";
  }
}

async function getCanvasHash(): Promise<string> {
  try {
    const canvas = document.createElement("canvas");
    canvas.width = 240;
    canvas.height = 60;
    const ctx = canvas.getContext("2d");
    if (!ctx) return "none";
    ctx.textBaseline = "alphabetic";
    ctx.fillStyle = "#f60";
    ctx.fillRect(100, 4, 62, 20);
    ctx.fillStyle = "#069";
    ctx.font = "15px 'Arial'";
    ctx.fillText("dupenodi.dev/book:fp,2026", 4, 18);
    ctx.strokeStyle = "rgba(120, 186, 176, 0.7)";
    ctx.beginPath();
    ctx.arc(50, 35, 18, 0, Math.PI * 1.5, true);
    ctx.stroke();
    return await sha256Short(canvas.toDataURL());
  } catch {
    return "none";
  }
}

function getAudioSignature(): string {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return "none";
    const ctx = new AudioCtx();
    const sig = [ctx.sampleRate, ctx.destination.maxChannelCount, ctx.baseLatency ?? 0].join(":");
    ctx.close().catch(() => {});
    return sig;
  } catch {
    return "none";
  }
}

function getOrSetStorageIds() {
  const out: Record<string, string> = {};
  const key = "_dp_vid";
  const sKey = "_dp_sid";

  try {
    const cookieMatch = document.cookie.match(/(?:^|;\s*)_dp_vid=([^;]+)/);
    if (cookieMatch?.[1]) out.cookie = decodeURIComponent(cookieMatch[1]);
  } catch {}

  try {
    const existingLocal = localStorage.getItem(key);
    if (existingLocal) out.local = existingLocal;
  } catch {}

  try {
    const existingSession = sessionStorage.getItem(sKey);
    if (existingSession) out.session = existingSession;
  } catch {}

  const persistentId = out.local || out.cookie || `v_${crypto.randomUUID().slice(0, 12)}`;
  const sessionId = out.session || `s_${crypto.randomUUID().slice(0, 12)}`;

  try {
    localStorage.setItem(key, persistentId);
    out.local = persistentId;
  } catch {}

  try {
    sessionStorage.setItem(sKey, sessionId);
    out.session = sessionId;
  } catch {}

  try {
    document.cookie = `_dp_vid=${encodeURIComponent(persistentId)}; path=/; max-age=31536000; SameSite=Lax`;
    out.cookie = persistentId;
  } catch {}

  return { persistentId, sessionId, storageIds: out };
}

export async function collectClientTelemetry(): Promise<{
  sessionId: string;
  fingerprint: string;
  client: ClientEnvironment;
}> {
  const { persistentId, sessionId, storageIds } = getOrSetStorageIds();
  const browserTimezone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  const tzOffsetMinutes = new Date().getTimezoneOffset();
  const languages = Array.from(navigator.languages || [navigator.language].filter(Boolean));
  const platform = navigator.platform || "unknown";
  const gpu = getGpuInfo();
  const screenStr = `${window.screen.width}x${window.screen.height}@${window.devicePixelRatio || 1}x (${window.screen.colorDepth}b)`;
  const viewport = `${window.innerWidth}x${window.innerHeight}`;
  const cores = navigator.hardwareConcurrency || undefined;
  const memory = (navigator as unknown as { deviceMemory?: number }).deviceMemory || undefined;
  const touchPoints = navigator.maxTouchPoints ?? 0;
  const webdriver = Boolean(navigator.webdriver);
  const [canvasHash, audioSig] = await Promise.all([getCanvasHash(), Promise.resolve(getAudioSignature())]);
  const audioHash = await sha256Short(audioSig);

  let uaData: Record<string, unknown> | undefined;
  const navUaData = (navigator as unknown as {
    userAgentData?: {
      mobile?: boolean;
      platform?: string;
      getHighEntropyValues?: (hints: string[]) => Promise<Record<string, unknown>>;
    };
  }).userAgentData;

  if (navUaData?.getHighEntropyValues) {
    try {
      uaData = await navUaData.getHighEntropyValues([
        "architecture",
        "bitness",
        "model",
        "platform",
        "platformVersion",
        "fullVersionList",
      ]);
    } catch {}
  }

  let connection: Record<string, unknown> | undefined;
  const navConn = (navigator as unknown as {
    connection?: { effectiveType?: string; rtt?: number; downlink?: number; saveData?: boolean };
  }).connection;
  if (navConn) {
    connection = {
      effectiveType: navConn.effectiveType,
      rtt: navConn.rtt,
      downlink: navConn.downlink,
      saveData: navConn.saveData,
    };
  }

  const hwSeed = [
    gpu,
    canvasHash,
    audioSig,
    screenStr,
    browserTimezone,
    languages.join(","),
    platform,
    cores ?? "",
    memory ?? "",
    touchPoints,
  ].join("|");
  const hwHash = await sha256Short(hwSeed);
  const fingerprint = `${hwHash}_${persistentId.replace(/^v_/, "").slice(0, 6)}`;

  return {
    sessionId,
    fingerprint,
    client: {
      browserTimezone,
      tzOffsetMinutes,
      languages,
      platform,
      gpu,
      screen: screenStr,
      viewport,
      cores,
      memory,
      touchPoints,
      webdriver,
      canvasHash,
      audioHash,
      connection,
      uaData,
      storageIds,
    },
  };
}
