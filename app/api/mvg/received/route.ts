import { getServerSession } from "@/lib/goalNavigatorStore";
import { getVotesForEmployee } from "@/lib/mvgStore";

const privateResponse = { headers: { "Cache-Control": "private, no-store" } };

export async function GET(request: Request) {
  const session = await getServerSession();
  const query = new URL(request.url).searchParams;
  if (!session?.id) {
    return Response.json({ error: "unauthorized" }, { ...privateResponse, status: 401 });
  }
  if (!session.employeeId || session.employeeId !== query.get("employeeId")) {
    return Response.json({ error: "forbidden" }, { ...privateResponse, status: 403 });
  }

  try {
    const received = await getVotesForEmployee(session.employeeId);
    const votes = (query.get("view") === "all" ? received : received.slice(0, 3))
      .map(({ id, fromEmployeeName, message, votedAt }) => ({ id, fromEmployeeName, message, votedAt }));
    return Response.json({ votes }, privateResponse);
  } catch {
    console.error("Received MVG votes unavailable");
    return Response.json({ error: "votes unavailable" }, { ...privateResponse, status: 503 });
  }
}
