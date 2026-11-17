import "server-only";
import { cookies } from "next/headers";
import { createSignedSessionToken, verifySignedSessionToken } from "@/lib/sessionToken";
import { getServerSession } from "@/lib/goalNavigatorStore";
import { getEvaluationAccess } from "@/lib/evaluationAccessStore";
import type { Account } from "@/lib/mockAccounts";

export function createEvaluationSession(account: Account): Promise<string | null> {
  return createSignedSessionToken({
    id: account.id,
    employeeId: account.employeeId,
    name: account.name,
    email: account.email,
    permissionId: account.permissionId,
    permissionName: account.permissionName,
  });
}

export async function getVerifiedEvaluationSession(): Promise<{ name: string; employeeId: string } | null> {
  const token = (await cookies()).get("kt_eval_session")?.value;
  const data = await verifySignedSessionToken(token);
  if (!data?.employeeId) return null;
  const session = await getServerSession();
  if (!session || session.id !== data.id || session.employeeId !== data.employeeId) return null;
  return { name: data.name, employeeId: data.employeeId };
}

export async function getEvaluationAccessSession() {
  const session = await getVerifiedEvaluationSession();
  if (!session) return null;
  try {
    const member = (await getEvaluationAccess()).find((entry) => entry.employeeId === session.employeeId);
    return member ? { ...session, role: member.role } : null;
  } catch (error) {
    console.error("評価権限の確認に失敗しました", error);
    return null;
  }
}
