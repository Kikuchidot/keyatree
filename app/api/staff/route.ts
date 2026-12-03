import { getServerSession } from "@/lib/goalNavigatorStore";
import { canManageNews, isReservedNewsIdentity } from "@/lib/newsAccess";
import { NextResponse } from "next/server";
import { listStaff, getStaff, saveStaff, saveAccount, listStoredAccounts } from "@/lib/staffServerStore";
import { withoutGrade } from "@/lib/gradePrivacy";
import { mockAccounts } from "@/lib/mockAccounts";
import { getEvaluationAccessIds } from "@/lib/evaluationAccessStore";
import { getEvaluationAccessSession } from "@/lib/evaluationAuth";
import type { Employee } from "@/lib/mockData";
import type { Account } from "@/lib/mockAccounts";

export async function GET() {
  try {
    const staff = await listStaff();
    return NextResponse.json({ staff: staff.map(withoutGrade) });
  } catch (err) {
    return NextResponse.json({ error: (err as Error).message }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const employee = body?.employee as Employee | undefined;
    const account = body?.account as Account | undefined;
    if (!employee?.id) {
      return NextResponse.json({ error: "employee is required" }, { status: 400 });
    }
    if (account?.email) {
      const [accessIds, storedAccounts] = await Promise.all([getEvaluationAccessIds(), listStoredAccounts()]);
      const affected = [...mockAccounts, ...storedAccounts].filter((existing) =>
        existing.id === account.id || existing.email.toLowerCase() === account.email.toLowerCase()
      );
      if ((isReservedNewsIdentity(account) || affected.some(isReservedNewsIdentity)) && !canManageNews(await getServerSession())) {
        return NextResponse.json({ error: "NEWS管理者のアカウントは変更できません" }, { status: 403 });
      }
      if ((accessIds.includes(account.employeeId) || affected.some((existing) => accessIds.includes(existing.employeeId))) &&
          !(await getEvaluationAccessSession())) {
        return NextResponse.json({ error: "評価権限者のアカウント変更には評価権限が必要です" }, { status: 403 });
      }
    }
    const existingStaff = await getStaff(employee.id);
    const savedStaff = await saveStaff({ ...existingStaff, ...withoutGrade(employee), grade: existingStaff?.grade ?? "" });
    let savedAccount: Account | null = null;
    if (account?.email) {
      savedAccount = await saveAccount(account);
    }
    return NextResponse.json({ staff: withoutGrade(savedStaff), account: savedAccount ? { ...savedAccount, password: undefined } : null });
  } catch (err) {
    return NextResponse.json({ error: (err as Error).message }, { status: 500 });
  }
}
