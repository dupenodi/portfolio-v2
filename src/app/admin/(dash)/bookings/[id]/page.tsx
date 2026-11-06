import Link from "next/link";
import { notFound } from "next/navigation";
import { adminDb } from "@/lib/supabase";
import { deleteBookingTrace } from "../../../actions";
import { ConfirmButton } from "../../../ui";

type Props = { params: Promise<{ id: string }> };

export default async function BookingTraceDetail({ params }: Props) {
  const { id } = await params;
  const db = adminDb();
  const { data: trace } = await db.from("booking_traces").select("*").eq("id", id).single();
  if (!trace) notFound();

  // Find related traces sharing the same device fingerprint, session_id, or IP
  const orFilters = [
    trace.fingerprint ? `fingerprint.eq.${trace.fingerprint}` : null,
    trace.session_id ? `session_id.eq.${trace.session_id}` : null,
    trace.ip ? `ip.eq.${trace.ip}` : null,
  ].filter(Boolean);

  let related: Array<{
    id: string;
    stage: string;
    name: string | null;
    email: string | null;
    ip: string | null;
    fingerprint: string | null;
    created_at: string;
  }> = [];

  if (orFilters.length > 0) {
    const { data: rel } = await db
      .from("booking_traces")
      .select("id, stage, name, email, ip, fingerprint, created_at")
      .or(orFilters.join(","))
      .neq("id", id)
      .order("created_at", { ascending: false })
      .limit(25);
    related = rel ?? [];
  }

  const loc = [trace.city, trace.region, trace.country].filter(Boolean).join(", ");
  const flags = (trace.flags as string[] | null) ?? [];

  return (
    <>
      <header className="admin-head">
        <div>
          <p className="admin-note">
            <Link href="/admin/bookings">← bookings</Link>
          </p>
          <h1>
            {trace.name || trace.email || trace.ip || "trace"}
            <span className="admin-pill" style={{ verticalAlign: "middle" }}>
              {trace.stage}
            </span>
          </h1>
        </div>
      </header>

      {flags.length > 0 ? (
        <div className="admin-error" style={{ marginBottom: 20 }}>
          <strong>signals triggered:</strong> {flags.join(" · ")}
        </div>
      ) : null}

      <div className="admin-grid">
        <section className="admin-highlights">
          <legend>person &amp; booking</legend>
          <p>
            <strong>name:</strong> {trace.name || "—"}
          </p>
          <p>
            <strong>email:</strong> {trace.email || "—"}
          </p>
          <p>
            <strong>company / role:</strong> {[trace.role, trace.company].filter(Boolean).join(" @ ") || "—"}
          </p>
          <p>
            <strong>profile link:</strong>{" "}
            {trace.linkedin ? (
              <a href={trace.linkedin} target="_blank" rel="noreferrer">
                {trace.linkedin} ↗
              </a>
            ) : (
              "—"
            )}
          </p>
          <p>
            <strong>phone:</strong> {trace.phone || "—"}
          </p>
          <p>
            <strong>topic:</strong> {trace.topic || "—"}
          </p>
          <p>
            <strong>notes:</strong> {trace.notes || "—"}
          </p>
          <p>
            <strong>provider / booking uid:</strong> {trace.provider || "—"} ·{" "}
            <span className="admin-code">{trace.booking_uid || "—"}</span>
          </p>
          {trace.honeypot ? (
            <p style={{ color: "var(--danger)" }}>
              <strong>honeypot filled:</strong> {trace.honeypot}
            </p>
          ) : null}
        </section>

        <section className="admin-highlights">
          <legend>network &amp; location</legend>
          <p>
            <strong>ip address:</strong> <span className="admin-code">{trace.ip || "—"}</span>
          </p>
          <p>
            <strong>location:</strong> {loc || "—"}
            {trace.latitude && trace.longitude ? ` (${trace.latitude}, ${trace.longitude})` : ""}
          </p>
          <p>
            <strong>isp / asn:</strong> {trace.asn || "—"}
          </p>
          <p>
            <strong>ip timezone:</strong> {trace.ip_timezone || "—"}
          </p>
          <p>
            <strong>browser timezone (real):</strong> {trace.browser_timezone || "—"}
          </p>
          <p>
            <strong>referrer:</strong> {trace.referrer || "—"}
          </p>
          <p>
            <strong>captured at:</strong> {new Date(trace.created_at).toUTCString()}
          </p>
        </section>

        <section className="admin-highlights">
          <legend>hardware &amp; browser fingerprint</legend>
          <p>
            <strong>device hash:</strong> <span className="admin-code">{trace.fingerprint || "—"}</span>
          </p>
          <p>
            <strong>session id:</strong> <span className="admin-code">{trace.session_id || "—"}</span>
          </p>
          <p>
            <strong>gpu renderer:</strong> {trace.gpu || "—"}
          </p>
          <p>
            <strong>platform / screen:</strong> {trace.platform || "—"} · {trace.screen || "—"}
          </p>
          <p>
            <strong>cpu cores / ram:</strong> {trace.cores ?? "—"} cores · {trace.memory ? `${trace.memory} GB` : "—"}
          </p>
          <p>
            <strong>languages:</strong> {Array.isArray(trace.languages) ? trace.languages.join(", ") : "—"}
          </p>
          <p>
            <strong>webdriver:</strong> {trace.webdriver ? "yes (automated)" : "no"}
          </p>
          <p>
            <strong>user agent:</strong> <span className="admin-sub-text">{trace.user_agent || "—"}</span>
          </p>
        </section>

        <section className="admin-highlights">
          <legend>form behavior</legend>
          <p>
            <strong>time on page:</strong> {trace.duration_ms != null ? `${(trace.duration_ms / 1000).toFixed(1)}s` : "—"}
          </p>
          <p>
            <strong>keystrokes:</strong> {trace.keystrokes ?? "—"}
          </p>
          <p>
            <strong>paste events:</strong> {trace.pastes ?? "—"}
          </p>
          <p>
            <strong>pointer movements:</strong> {trace.pointer_moves ?? "—"}
          </p>
        </section>
      </div>

      {related.length > 0 ? (
        <>
          <h2 className="admin-sub">other traces from same device, session, or ip ({related.length})</h2>
          <table className="admin-table">
            <thead>
              <tr>
                <th>when</th>
                <th>stage</th>
                <th>who</th>
                <th>ip</th>
                <th>device hash</th>
              </tr>
            </thead>
            <tbody>
              {related.map((r) => (
                <tr key={r.id}>
                  <td>
                    <Link href={`/admin/bookings/${r.id}`} className="admin-row-link">
                      {new Date(r.created_at).toLocaleString()}
                    </Link>
                  </td>
                  <td>{r.stage}</td>
                  <td>{[r.name, r.email].filter(Boolean).join(" · ") || "—"}</td>
                  <td className="admin-code">{r.ip || "—"}</td>
                  <td className="admin-code">{r.fingerprint || "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      ) : null}

      <h2 className="admin-sub">raw telemetry payload</h2>
      <pre
        className="admin-code"
        style={{
          padding: 16,
          borderRadius: 10,
          border: "1px solid var(--line)",
          background: "var(--panel)",
          overflowX: "auto",
          margin: 0,
        }}
      >
        {JSON.stringify(trace.raw, null, 2)}
      </pre>

      <form action={deleteBookingTrace.bind(null, trace.id)} className="admin-danger-zone">
        <ConfirmButton message="delete this trace?">delete trace</ConfirmButton>
      </form>
    </>
  );
}
