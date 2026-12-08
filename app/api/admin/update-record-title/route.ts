import { NextResponse } from "next/server";

export async function POST() {
  return NextResponse.json({ error: "goal sheet titles are fixed" }, { status: 403 });
}
