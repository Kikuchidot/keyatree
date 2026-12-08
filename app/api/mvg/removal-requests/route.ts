import { assertMvgAdmin } from "@/lib/mvgActions";
import { listMvgRemovalRequests, reviewMvgRemoval } from "@/lib/mvgStore";

function respond(data: unknown, status = 200) {
  return Response.json(data, { status, headers: { "Cache-Control": "private, no-store" } });
}

export async function GET() {
  const auth = await assertMvgAdmin();
  if (!auth.ok) return respond({ message: auth.message }, 403);
  try {
    return respond({ requests: await listMvgRemovalRequests() });
  } catch {
    return respond({ message: "削除申請を取得できませんでした。" }, 503);
  }
}

export async function POST(request: Request) {
  const auth = await assertMvgAdmin();
  if (!auth.ok) return respond({ message: auth.message }, 403);
  if (!/^application\/json(?:;|$)/i.test(request.headers.get("content-type") ?? "")) {
    return respond({ message: "無効なリクエストです。" }, 415);
  }
  const body = await request.json().catch(() => null);
  if (typeof body?.voteId !== "string" || !body.voteId || body.voteId.length > 128 || (body.mode !== "approve" && body.mode !== "reject")) {
    return respond({ message: "無効なリクエストです。" }, 400);
  }
  try {
    const result = await reviewMvgRemoval({ id: auth.session.id, name: auth.session.name }, body.voteId, body.mode);
    return result.ok ? respond({ status: result.status }) : respond({ message: result.message }, result.status);
  } catch {
    return respond({ message: "削除申請を処理できませんでした。" }, 503);
  }
}
