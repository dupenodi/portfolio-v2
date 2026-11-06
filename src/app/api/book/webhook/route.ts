import { recordBookingTrace } from "@/lib/booking-trace";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Webhook receiver for Cal.com (BOOKING_CREATED, etc.) or Calendly (invitee.created).
export async function POST(request: Request) {
  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body) {
    return Response.json({ ok: false }, { status: 400 });
  }

  // Cal.com webhook shape: { triggerEvent, payload: { uid, title, attendees: [{ name, email, timeZone }], responses, metadata } }
  // Calendly webhook shape: { event, payload: { email, name, uri, timezone, questions_and_answers } }
  const payload = (body.payload ?? body) as Record<string, unknown>;
  const attendees = Array.isArray(payload.attendees) ? (payload.attendees as Record<string, unknown>[]) : [];
  const firstAttendee = attendees[0] ?? {};
  const responses = (payload.responses ?? {}) as Record<string, { value?: unknown }>;

  const provider = typeof body.triggerEvent === "string" ? "cal.com" : typeof body.event === "string" ? "calendly" : "webhook";
  const bookingUid =
    (typeof payload.uid === "string" && payload.uid) ||
    (typeof payload.uri === "string" && payload.uri) ||
    undefined;
  const name =
    (typeof firstAttendee.name === "string" && firstAttendee.name) ||
    (typeof payload.name === "string" && payload.name) ||
    (typeof responses.name?.value === "string" ? responses.name.value : undefined);
  const email =
    (typeof firstAttendee.email === "string" && firstAttendee.email) ||
    (typeof payload.email === "string" && payload.email) ||
    (typeof responses.email?.value === "string" ? responses.email.value : undefined);
  const attendeeTz =
    (typeof firstAttendee.timeZone === "string" && firstAttendee.timeZone) ||
    (typeof payload.timezone === "string" && payload.timezone) ||
    undefined;
  const notes =
    (typeof payload.additionalNotes === "string" && payload.additionalNotes) ||
    (typeof responses.notes?.value === "string" ? responses.notes.value : undefined);

  await recordBookingTrace(request, {
    stage: "webhook",
    provider,
    bookingUid,
    name,
    email,
    notes,
    client: attendeeTz ? { browserTimezone: attendeeTz } : undefined,
    queryParams: {
      webhookEvent: String(body.triggerEvent || body.event || "unknown"),
      rawSummary: JSON.stringify(body).slice(0, 3000),
    },
  });

  return Response.json({ ok: true });
}
