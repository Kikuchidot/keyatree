import { NextResponse } from "next/server";
import { findStoredAccountByEmail } from "@/lib/staffServerStore";
import { createEvaluationSession } from "@/lib/evaluationAuth";

export async function POST(request: Request) {
  try {
    const { email, password } = (await request.json()) as {
      email?: string;
      password?: string;
    };
    const trimmed = (email ?? "").trim();
    const pass = (password ?? "").trim();
    if (!trimmed || !pass) {
      return NextResponse.json({ error: "email and password required" }, { status: 400 });
    }

    const account = await findStoredAccountByEmail(trimmed);

    if (!account) {
      return NextResponse.json({ field: "email", message: "このメールアドレスは登録されていません" });
    }
    // パスワードは前後空白を無視して比較（コピペ時の余分な空白対策）
    if ((account.password ?? "").trim() !== pass) {
      return NextResponse.json({ field: "password", message: "パスワードが正しくありません" });
    }
    if (!account.isActive) {
      return NextResponse.json({ field: "form", message: "このアカウントは無効化されています。管理者にお問い合わせください" });
    }

    const response = NextResponse.json({
      ok: true,
      account: {
        id: account.id,
        name: account.name,
        email: account.email,
        permissionId: account.permissionId,
        permissionName: account.permissionName,
        employeeId: account.employeeId,
      },
    });
    const token = await createEvaluationSession(account);
    if (!token) return NextResponse.json({ error: "セッションを発行できませんでした" }, { status: 500 });
    const cookieOptions = {
      secure: new URL(request.url).protocol === "https:",
      sameSite: "lax" as const,
      path: "/",
      maxAge: 8 * 60 * 60,
    };
    response.cookies.set("kt_session", token, { ...cookieOptions, httpOnly: true });
    response.cookies.set("kt_eval_session", token, { ...cookieOptions, httpOnly: true });
    response.cookies.set("kt_display_session", encodeURIComponent(JSON.stringify({
      id: account.id,
      name: account.name,
      email: account.email,
      permissionId: account.permissionId,
      permissionName: account.permissionName,
      employeeId: account.employeeId,
    })), { ...cookieOptions, httpOnly: false });
    return response;
  } catch (err) {
    return NextResponse.json({ error: (err as Error).message }, { status: 500 });
  }
}
