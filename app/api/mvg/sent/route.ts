import { getServerSession } from "@/lib/goalNavigatorStore";
import { listSentMvgVotes, removeOrRequestMvgVote } from "@/lib/mvgStore";

function respond(data: unknown, status = 200) {
  return Response.json(data, { status, headers: { "Cache-Control": "private, no-store" } });
}

export async function GET() {
  const session = await getServerSession();
  if (!session?.id) return respond({ message: "ログインしてください。" }, 401);
  try {
    return respond({ votes: await listSentMvgVotes(session.employeeId || session.id) });
  } catch {
    return respond({ message: "送信履歴を取得できませんでした。" }, 503);
  }
}

export async function POST(request: Request) {
  const session = await getServerSession();
  if (!session?.id) return respond({ message: "ログインしてください。" }, 401);
  if (!/^application\/json(?:;|$)/i.test(request.headers.get("content-type") ?? "")) {
    return respond({ message: "無効なリクエストです。" }, 415);
  }
  const body = await request.json().catch(() => null);
  if (typeof body?.voteId !== "string" || !body.voteId || body.voteId.length > 128
    || (body.mode !== "remove" && body.mode !== "request")
    || (body.reason !== undefined && (typeof body.reason !== "string" || body.reason.length > 500))) {
    return respond({ message: "無効なリクエストです。" }, 400);
  }
  try {
    const result = await removeOrRequestMvgVote(session.employeeId || session.id, { id: session.id, name: session.name }, body.voteId, body.mode, body.reason?.trim() ?? "");
    return result.ok ? respond({ status: result.status }) : respond({ message: result.message }, result.status);
  } catch {
    return respond({ message: "投票の削除・申請を処理できませんでした。" }, 503);
  }
}
