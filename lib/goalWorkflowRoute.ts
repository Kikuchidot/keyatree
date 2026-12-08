import { revalidatePath } from "next/cache";
import { getServerSession, type NavigatorKind } from "@/lib/goalNavigatorStore";
import { getGoalEditor, mutateGoal } from "@/lib/goalWorkflowService";
import { isGoalPeriod } from "@/lib/quantitativeGoalWorkflow";

function response(body: unknown, status = 200) {
  return Response.json(body, { status, headers: { "Cache-Control": "private, no-store" } });
}

export async function readGoalWorkflow(kind: NavigatorKind, request: Request) {
  const session = await getServerSession();
  if (!session?.id) return response({ message: "ログインしてください。" }, 401);
  const query = new URL(request.url).searchParams;
  const id = query.get("id");
  const period = query.get("period");
  if ((!id && !isGoalPeriod(period)) || (id && id.length > 120)) return response({ message: "対象月を確認してください。" }, 400);
  try {
    const result = await getGoalEditor(kind, session, id, period);
    return response(result, result.ok ? 200 : result.status);
  } catch {
    return response({ message: "シートを読み込めませんでした。" }, 503);
  }
}

export async function writeGoalWorkflow(kind: NavigatorKind, request: Request) {
  const session = await getServerSession();
  if (!session?.id) return response({ message: "ログインしてください。" }, 401);
  if (!/^application\/json(?:;|$)/i.test(request.headers.get("content-type") ?? "")) return response({ message: "リクエスト形式が正しくありません。" }, 415);
  const body = await request.json().catch(() => null);
  if (!body || typeof body !== "object" || Object.keys(body).some((key) => !["id", "period", "revision", "operation", "answers"].includes(key))
    || (body.id !== null && (typeof body.id !== "string" || !body.id || body.id.length > 120))
    || !isGoalPeriod(body.period) || (body.revision !== null && typeof body.revision !== "string")
    || (body.operation !== "draft" && body.operation !== "advance")
    || !body.answers || typeof body.answers !== "object" || Array.isArray(body.answers)
    || Object.keys(body.answers).length > 100 || Object.values(body.answers).some((value) => typeof value !== "string" || value.length > 10000)) {
    return response({ message: "入力を確認してください。" }, 400);
  }
  try {
    const result = await mutateGoal(kind, session, body);
    if (!result.ok) return response(result, result.status);
    const root = kind === "qualitative" ? "/qualitative-goal-navigator" : "/goal-navigator";
    revalidatePath(root);
    revalidatePath(`${root}/history`);
    revalidatePath("/my-goals");
    revalidatePath("/approvals/goal-navigators");
    return response(result);
  } catch {
    return response({ message: "保存できませんでした。再読み込みしてからお試しください。" }, 503);
  }
}
