import { NextResponse } from "next/server";
import { getServerSession } from "@/lib/goalNavigatorStore";
import { emailNotificationEnabled, setEmailNotificationEnabled } from "@/lib/emailNotificationPreference";

export const dynamic = "force-dynamic";

export async function GET() {
  const session = await getServerSession();
  if (!session?.id) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  try {
    return NextResponse.json({ enabled: await emailNotificationEnabled(session.id) }, {
      headers: { "Cache-Control": "private, no-store" },
    });
  } catch {
    return NextResponse.json({ error: "preference unavailable" }, { status: 503 });
  }
}

export async function PUT(request: Request) {
  const session = await getServerSession();
  if (!session?.id) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const body = await request.json().catch(() => null);
  if (typeof body?.enabled !== "boolean") {
    return NextResponse.json({ error: "enabled must be a boolean" }, { status: 400 });
  }
  try {
    await setEmailNotificationEnabled(session.id, body.enabled);
    return NextResponse.json({ enabled: body.enabled });
  } catch {
    return NextResponse.json({ error: "preference unavailable" }, { status: 503 });
  }
}
