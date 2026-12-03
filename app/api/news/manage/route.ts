import { getServerSession } from "@/lib/goalNavigatorStore";
import { parseNewsInput } from "@/lib/news";
import { canManageNews } from "@/lib/newsAccess";
import { listNews, saveNews } from "@/lib/newsStore";
import { revalidatePath } from "next/cache";

function reply(body: object, status = 200) {
  return Response.json(body, { status, headers: { "Cache-Control": "private, no-store" } });
}

export async function GET() {
  if (!canManageNews(await getServerSession())) return reply({ error: "閲覧権限がありません" }, 403);
  try {
    return reply({ items: await listNews() });
  } catch {
    return reply({ error: "NEWSを読み込めませんでした" }, 503);
  }
}

async function change(request: Request) {
  if (!canManageNews(await getServerSession())) return reply({ error: "操作権限がありません" }, 403);
  if (request.headers.get("sec-fetch-site") === "cross-site") return reply({ error: "操作権限がありません" }, 403);
  if (request.headers.get("content-type")?.split(";")[0].trim().toLowerCase() !== "application/json") {
    return reply({ error: "JSONで送信してください" }, 415);
  }
  const value = await request.json().catch(() => null);
  const method = request.method;
  const id = method === "POST" ? crypto.randomUUID() : value?.id;
  const input = method === "DELETE" ? null : parseNewsInput(value);
  if (typeof id !== "string" || !/^(n[1-5]|[a-f0-9-]{36})$/.test(id) || (method !== "DELETE" && !input)) {
    return reply({ error: "入力内容を確認してください" }, 400);
  }
  try {
    if (method !== "POST" && !(await listNews()).some((item) => item.id === id)) {
      return reply({ error: "NEWSが見つかりません" }, 404);
    }
    await saveNews(input ? { ...input, id } : { id, deleted: true });
    revalidatePath("/employees/[id]", "page");
    revalidatePath("/news/manage");
    return reply({ id }, method === "POST" ? 201 : 200);
  } catch {
    return reply({ error: "NEWSを保存できませんでした" }, 503);
  }
}

export { change as POST, change as PATCH, change as DELETE };
