import { NextResponse } from "next/server";
import { getVerifiedEvaluationSession } from "@/lib/evaluationAuth";
import { listEvaluationNotifications, markEvaluationNotificationRead } from "@/lib/evaluationStore";

export const dynamic = "force-dynamic";

export async function GET() {
  const session = await getVerifiedEvaluationSession();
  if (!session) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const notifications = await listEvaluationNotifications(session.employeeId);
  return NextResponse.json({ notifications }, { headers: { "Cache-Control": "no-store" } });
}

export async function POST(request: Request) {
  const session = await getVerifiedEvaluationSession();
  if (!session) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const body = await request.json().catch(() => null) as { id?: unknown } | null;
  if (typeof body?.id !== "string") return NextResponse.json({ error: "invalid request" }, { status: 400 });
  const updated = await markEvaluationNotificationRead(session.employeeId, body.id, new Date().toISOString());
  if (!updated) return NextResponse.json({ error: "not found" }, { status: 404 });
  return NextResponse.json({ ok: true });
}
