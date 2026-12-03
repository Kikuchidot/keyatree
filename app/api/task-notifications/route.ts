import { getServerSession } from "@/lib/goalNavigatorStore";
import { listTaskNotifications } from "@/lib/taskServerStore";

export async function GET(request: Request) {
  const headers = { "Cache-Control": "private, no-store" };
  const session = await getServerSession();
  const memberId = session?.employeeId || session?.id;
  if (!memberId) return Response.json({ error: "unauthorized" }, { status: 401, headers });

  const offset = new URL(request.url).searchParams.get("offset");
  const minutes = offset === null ? -540 : Number(offset);
  if (!Number.isInteger(minutes) || Math.abs(minutes) > 840) {
    return Response.json({ error: "invalid offset" }, { status: 400, headers });
  }

  const notifications = await listTaskNotifications(memberId, minutes);
  return Response.json({ notifications }, { headers });
}
