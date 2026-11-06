import { recordBookingTrace, tracePayloadSchema } from "@/lib/booking-trace";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const json = await request.json().catch(() => null);
  const parsed = tracePayloadSchema.safeParse(json);
  if (!parsed.success) {
    return Response.json({ ok: false }, { status: 400 });
  }

  const result = await recordBookingTrace(request, parsed.data);
  return Response.json({ ok: true, id: result.id }, { headers: { "Cache-Control": "no-store" } });
}
