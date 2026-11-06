import Link from "next/link";
import { adminDb } from "@/lib/supabase";

type TraceRow = {
  id: string;
  session_id: string | null;
  fingerprint: string | null;
  stage: string;
  provider: string | null;
  booking_uid: string | null;
  name: string | null;
  email: string | null;
  company: string | null;
  role: string | null;
  ip: string | null;
  city: string | null;
  region: string | null;
  country: string | null;
  asn: string | null;
  ip_timezone: string | null;
  browser_timezone: string | null;
  gpu: string | null;
  flags: string[] | null;
  created_at: string;
};

export default async function BookingsList() {
  const { data, error } = await adminDb()
    .from("booking_traces")
    .select(
      "id, session_id, fingerprint, stage, provider, booking_uid, name, email, company, role, ip, city, region, country, asn, ip_timezone, browser_timezone, gpu, flags, created_at",
    )
    .order("created_at", { ascending: false })
    .limit(200);

  const rows = (data ?? []) as TraceRow[];

  // Count repeat fingerprints and IPs across traces
  const fpCounts = new Map<string, number>();
  const ipCounts = new Map<string, number>();
  for (const r of rows) {
    if (r.fingerprint) fpCounts.set(r.fingerprint, (fpCounts.get(r.fingerprint) ?? 0) + 1);
    if (r.ip) ipCounts.set(r.ip, (ipCounts.get(r.ip) ?? 0) + 1);
  }

  return (
    <>
      <header className="admin-head">
        <div>
          <h1>bookings &amp; traces</h1>
          <p className="admin-note">
            every visit, intake submission, post-booking redirect (/book/confirmed), and webhook.
          </p>
        </div>
      </header>

      {error ? (
        <p className="admin-error">
          couldn&apos;t read booking_traces ({error.message}). run the migration in{" "}
          <code>supabase/migrations/20261106120000_booking_traces.sql</code>.
        </p>
      ) : null}

      <table className="admin-table">
        <thead>
          <tr>
            <th>when / stage</th>
            <th>who</th>
            <th>network / ip</th>
            <th>device / real tz</th>
            <th>signals</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => {
            const loc = [r.city, r.region, r.country].filter(Boolean).join(", ");
            const fpRepeat = r.fingerprint ? (fpCounts.get(r.fingerprint) ?? 0) : 0;
            const ipRepeat = r.ip ? (ipCounts.get(r.ip) ?? 0) : 0;
            const flags = r.flags ?? [];
            const time = new Date(r.created_at).toLocaleString("en-US", {
              month: "short",
              day: "numeric",
              hour: "2-digit",
              minute: "2-digit",
              second: "2-digit",
            });

            return (
              <tr key={r.id}>
                <td>
                  <Link href={`/admin/bookings/${r.id}`} className="admin-row-link">
                    {time}
                  </Link>
                  <span className="admin-sub-text">
                    {r.stage}
                    {r.provider ? ` · ${r.provider}` : ""}
                  </span>
                </td>
                <td>
                  {r.name || r.email ? (
                    <>
                      <span>{r.name || "—"}</span>
                      <span className="admin-sub-text">{r.email || ""}</span>
                      {r.company || r.role ? (
                        <span className="admin-sub-text">{[r.role, r.company].filter(Boolean).join(" @ ")}</span>
                      ) : null}
                    </>
                  ) : (
                    <span className="admin-sub-text">anonymous view</span>
                  )}
                </td>
                <td>
                  <span className="admin-code">{r.ip || "—"}</span>
                  {ipRepeat > 1 ? <span className="admin-pill">{ipRepeat}× ip</span> : null}
                  {loc ? <span className="admin-sub-text">{loc}</span> : null}
                  {r.asn ? <span className="admin-sub-text">{r.asn}</span> : null}
                </td>
                <td>
                  <span>{r.browser_timezone || "—"}</span>
                  {r.ip_timezone && r.browser_timezone && r.ip_timezone !== r.browser_timezone ? (
                    <span className="admin-sub-text">ip tz: {r.ip_timezone}</span>
                  ) : null}
                  {r.fingerprint ? (
                    <span className="admin-sub-text admin-code">
                      fp: {r.fingerprint} {fpRepeat > 1 ? `(${fpRepeat}×)` : ""}
                    </span>
                  ) : null}
                </td>
                <td>
                  {flags.length > 0 ? (
                    <div style={{ display: "flex", flexWrap: "wrap", gap: 4 }}>
                      {flags.map((f) => (
                        <span key={f} className="admin-pill" style={{ marginLeft: 0, color: "var(--danger)" }}>
                          {f}
                        </span>
                      ))}
                    </div>
                  ) : (
                    <span className="admin-sub-text">clean</span>
                  )}
                </td>
              </tr>
            );
          })}
          {rows.length === 0 ? (
            <tr>
              <td colSpan={5} className="admin-empty">
                no traces recorded yet.
              </td>
            </tr>
          ) : null}
        </tbody>
      </table>
    </>
  );
}
