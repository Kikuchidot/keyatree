import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { canManageNews } from "@/lib/newsAccess";
import { verifySignedSessionToken } from "@/lib/sessionToken";

const PUBLIC_PATHS = ["/login", "/api/auth", "/api/admin/debug-records", "/api/admin/update-record-title"];

export async function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;

  if (PUBLIC_PATHS.some((p) => pathname.startsWith(p))) {
    return NextResponse.next();
  }

  const session = await verifySignedSessionToken(req.cookies.get("kt_session")?.value);
  if (pathname === "/api/news/manage" && !canManageNews(session)) {
    return NextResponse.json({ error: "NEWSの管理権限がありません" }, { status: 403, headers: { "Cache-Control": "private, no-store" } });
  }
  if (pathname === "/news/manage" && session && !canManageNews(session)) {
    return new NextResponse(
      '<!doctype html><html lang="ja"><meta charset="utf-8"><title>NEWS管理 | 403</title><main><h1>閲覧権限がありません</h1><p><a href="/features">機能一覧へ戻る</a></p></main></html>',
      { status: 403, headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "private, no-store" } },
    );
  }
  if (!session) {
    const loginUrl = new URL("/login", req.url);
    loginUrl.searchParams.set("redirect", pathname === "/tasks/channels" ? pathname + req.nextUrl.search : pathname);
    const res = NextResponse.redirect(loginUrl);
    res.cookies.delete("kt_session");
    res.cookies.delete("kt_eval_session");
    res.cookies.delete("kt_display_session");
    return res;
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|avatars).*)"],
};
