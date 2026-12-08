import { createHash } from "node:crypto";
import { getGoalAssignment } from "@/lib/goalAssignmentStore";
import { isGoalAdmin, isOwnerOf } from "@/lib/goalAccess";
import { getNavigatorRecordById, listNavigatorRecords, saveQuantitativeWorkflowRecord, type NavigatorRecord, type NavigatorSession } from "@/lib/goalNavigatorStore";
import { getStaff } from "@/lib/staffServerStore";
import { publicNavigatorRecord } from "@/lib/gradePrivacy";
import { currentGoalStage, editableGoalFields, goalStageEditable, goalValidation, nextGoalStage, recordGoalPeriod, type GoalFieldError, type GoalStage } from "@/lib/quantitativeGoalWorkflow";

export type GoalEditorView = {
  record: NavigatorRecord | null;
  period: string | null;
  stage: GoalStage | null;
  canEdit: boolean;
  missingAssignee: boolean;
  employeeName: string;
};

function fail(status: number, message: string, errors?: GoalFieldError[]) {
  return { ok: false as const, status, message, errors };
}

export async function getQuantitativeGoalEditor(session: NavigatorSession, id: string | null, requestedPeriod: string | null) {
  const ownerId = session.employeeId || session.id;
  if (!ownerId) return fail(403, "本人情報を確認できませんでした。");
  let record = id ? await getNavigatorRecordById(id) : null;
  if (id && (!record || record.kind !== "quantitative")) return fail(404, "シートが見つかりません。");
  if (!id && requestedPeriod) {
    const owned = await listNavigatorRecords({ kind: "quantitative", ownerId });
    record = owned.find((item) => recordGoalPeriod(item) === requestedPeriod) ?? null;
  }
  const period = record ? recordGoalPeriod(record) : requestedPeriod;
  const stage = record ? currentGoalStage(record) : "setup";
  const owner = !record || isOwnerOf(session, record);
  const assignment = record && period && record.employeeId ? await getGoalAssignment(period, record.employeeId) : null;
  const primary = Boolean(session.employeeId && assignment?.primaryApproverId === session.employeeId);
  const secondary = Boolean(session.employeeId && assignment?.secondaryApproverId === session.employeeId);
  if (!owner && !primary && !secondary && !isGoalAdmin(session)) return fail(403, "このシートを閲覧する権限がありません。");
  const missingAssignee = stage === "primary" ? !assignment?.primaryApproverId : stage === "secondary" && !assignment?.secondaryApproverId;
  const view: GoalEditorView = {
    record: record ? publicNavigatorRecord(record) : null, period, stage,
    canEdit: Boolean(period && goalStageEditable(stage, period, { owner, primary, secondary })),
    missingAssignee, employeeName: record?.employeeName ?? session.name,
  };
  return { ok: true as const, view };
}

export async function mutateQuantitativeGoal(session: NavigatorSession, input: {
  id: string | null; period: string | null; revision: string | null; operation: "draft" | "advance"; answers: Record<string, string>;
}) {
  const loaded = await getQuantitativeGoalEditor(session, input.id, input.period);
  if (!loaded.ok) return loaded;
  const { record, canEdit, stage, period } = loaded.view;
  if (period !== input.period || (record?.updatedAt ?? null) !== input.revision || (record && !input.id)) {
    return fail(409, "シートが更新されています。読み直してから操作してください。");
  }
  if (!canEdit || !stage || stage === "complete" || !period) return fail(403, "現在の段階ではこのシートを編集できません。");
  const allowed = new Set(editableGoalFields(stage).map(({ key }) => key));
  if (Object.keys(input.answers).some((key) => !allowed.has(key))) return fail(403, "現在の段階で入力できない項目が含まれています。");
  const answers = { ...record?.answers, ...input.answers };
  if (input.operation === "advance") {
    const errors = goalValidation(stage, answers);
    if (errors.length) return fail(422, "未入力または形式が正しくない欄があります。", errors);
  }
  const next = input.operation === "advance" ? nextGoalStage(stage, period) : stage;
  const now = new Date(Math.max(Date.now(), record ? Date.parse(record.updatedAt) + 1 || 0 : 0)).toISOString();
  const ownerId = session.employeeId || session.id!;
  const profile = !record && session.employeeId ? await getStaff(session.employeeId) : null;
  const [year, month] = period.split("-");
  const nextRecord: NavigatorRecord = {
    ...(record ?? {
      id: `quant-${createHash("sha256").update(`${ownerId}:${period}`).digest("hex").slice(0, 32)}`,
      ownerId, employeeId: session.employeeId || ownerId, employeeName: session.name,
      department: profile?.team || profile?.department || "", title: `${year}年${month}月｜定量目標設定シート`, createdAt: now,
    }),
    kind: "quantitative", answers, updatedAt: now,
    status: next === "complete" ? "approved" : next === "primary" || next === "secondary" ? "submitted" : "draft",
    quantitativeWorkflow: { period, stage: next, draftSavedAt: input.operation === "draft" ? now : undefined },
    ...(input.operation === "advance" && stage === "monthly" ? { submittedAt: now } : {}),
    ...(next === "complete" ? { approvedAt: now, approvedBy: session.name } : {}),
  };
  if (!(await saveQuantitativeWorkflowRecord(record, nextRecord, { actorId: session.id, actorName: session.name }))) {
    return fail(409, "シートが更新されています。読み直してから操作してください。");
  }
  return getQuantitativeGoalEditor(session, nextRecord.id, null);
}
