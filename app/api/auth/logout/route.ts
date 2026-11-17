import { NextResponse } from "next/server";

export async function POST() {
  const response = NextResponse.json({ ok: true });
  response.cookies.delete("kt_session");
  response.cookies.delete("kt_eval_session");
  response.cookies.delete("kt_display_session");
  return response;
}
