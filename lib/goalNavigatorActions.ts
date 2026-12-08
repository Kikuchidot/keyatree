"use server";

import { getNavigatorRecordById, getServerSession, listNavigatorRecords, type ItemComment, type NavigatorKind, type NavigatorRecord } from "@/lib/goalNavigatorStore";
import { filterRecordsForApprover, hasApproverAccess, isAssignedApproverOf, isGoalAdmin, isOwnerOf, dedupeRecordsByPeriod } from "@/lib/goalAccess";
import { getStaff } from "@/lib/staffServerStore";
import { publicNavigatorRecord } from "@/lib/gradePrivacy";

type LegacyMutationResult = { ok: false; message: string } | { ok: true; record: NavigatorRecord };

function workflowRequired(): LegacyMutationResult {
  return { ok: false, message: "目標シートは現在の段階の画面から操作してください。" };
}

export async function saveNavigatorRecord(_input: unknown) { return workflowRequired(); }
export async function approveNavigatorRecordAction(_recordId: string, _comment?: string) { return workflowRequired(); }
export async function rejectNavigatorRecordAction(_recordId: string, _comment: string) { return workflowRequired(); }
export async function setTempEditAction(_recordId: string, _active: boolean, _reason?: string) { return workflowRequired(); }
export async function addProgressUpdateAction(_recordId: string, _body: string, _percent?: number) { return workflowRequired(); }
export async function addProgressReplyAction(_recordId: string, _updateId: string, _body: string) { return workflowRequired(); }
export async function updateGoalMetricsAction(_recordId: string, _patch: Record<string, string>) { return workflowRequired(); }
export async function updateNavigatorAnswersAction(_recordId: string, _answers: Record<string, string>) { return workflowRequired(); }
export async function updateOwnNavigatorAnswersAction(_recordId: string, _answers: Record<string, string>) { return workflowRequired(); }
export async function addItemCommentAction(_recordId: string, _target: ItemComment["target"], _body: string) { return workflowRequired(); }

export async function getNavigatorRecordDetail(recordId: string): Promise<
  | {
      ok: true;
      record: NavigatorRecord;
      canApprove: boolean;
      isOwner: boolean;
      isAdmin: boolean;
    }
  | { ok: false; message: string }
> {
  const session = await getServerSession();
  if (!session) return { ok: false, message: "ログイン情報を確認できませんでした" };

  const record = await getNavigatorRecordById(recordId);
  if (!record) return { ok: false, message: "対象レコードが見つかりません" };

  const isOwner = isOwnerOf(session, record);
  const admin = isGoalAdmin(session);
  const approver = admin || (await isAssignedApproverOf(session, record));

  if (!approver && !isOwner) {
    return { ok: false, message: "この目標設定を閲覧する権限がありません" };
  }

  return { ok: true, record: publicNavigatorRecord(record), canApprove: approver, isOwner, isAdmin: admin };
}

export async function getMyNavigatorRecords(kind?: NavigatorKind): Promise<NavigatorRecord[]> {
  const session = await getServerSession();
  const ownerId = session?.employeeId || session?.id || session?.email;
  if (!ownerId) return [];
  const records = await listNavigatorRecords({ kind, ownerId, employeeId: session.employeeId });
  return dedupeRecordsByPeriod(records).map(publicNavigatorRecord);
}

export async function getApprovalNavigatorRecords(kind?: NavigatorKind): Promise<NavigatorRecord[]> {
  const session = await getServerSession();
  if (!session) return [];
  const records = await listNavigatorRecords({ kind, includeAll: true });
  const scoped = await filterRecordsForApprover(session, records);
  const deduped = dedupeRecordsByPeriod(scoped);
  return deduped.filter((record) => record.status === "submitted" || record.status === "rejected").map(publicNavigatorRecord);
}

/** 承認一覧などのアクセス可否: 管理者（全件）または担当承認者（担当分） */
export async function getApprovalAccess(): Promise<boolean> {
  const session = await getServerSession();
  return await hasApproverAccess(session);
}

export async function getApprovedNavigatorRecords(kind?: NavigatorKind): Promise<NavigatorRecord[]> {
  const session = await getServerSession();
  if (!session) return [];
  const records = await listNavigatorRecords({ kind, includeAll: true });
  const scoped = await filterRecordsForApprover(session, records);
  const deduped = dedupeRecordsByPeriod(scoped);
  return deduped.filter((record) => record.status === "approved").map(publicNavigatorRecord);
}

export async function getMyProfile(): Promise<{
  name: string;
  department: string;
  employeeId: string;
} | null> {
  const session = await getServerSession();
  if (!session) return null;
  let department = "";
  const employeeId = session.employeeId || "";
  if (employeeId) {
    try {
      const staff = await getStaff(employeeId);
      if (staff) department = staff.team || staff.department || "";
    } catch {
      // フォールバック（取得失敗時は空のまま）
    }
  }
  return { name: session.name || "", department, employeeId };
}