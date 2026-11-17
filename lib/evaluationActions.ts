"use server";

import { revalidatePath } from "next/cache";
import {
  getEvaluationPeriod,
  getEvaluationRecord,
  getEvaluationRosterOrder,
  listEvaluationPeriods,
  listEvaluationRecords,
  saveEvaluationNotification,
  saveEvaluationPeriod,
  saveEvaluationRecord,
  saveEvaluationRosterOrder,
  type EvaluationCool,
  type EvaluationPeriod,
  type EvaluationRecord,
} from "@/lib/evaluationStore";
import { listNavigatorRecords } from "@/lib/goalNavigatorStore";
import { getEvaluationAccessSession } from "@/lib/evaluationAuth";
import { getEvaluationAccess, saveEvaluationAccess } from "@/lib/evaluationAccessStore";
import {
  normalizeEvaluationAccess,
  nextEvaluationApprovalStatus,
  canReadEvaluationContent,
  canEditEvaluationContent,
  type EvaluationAccessMember,
  type EvaluationAccessRole,
  type EvaluationApprovalRole,
} from "@/lib/evaluationApproval";
import { periodFromTitle } from "@/lib/goalAccess";
import {
  createEvaluationShareNotification,
  createFinalEvaluationResult,
  shareableEvaluationRecord,
} from "@/lib/evaluationSharing";
import { getStaff, listStaff, saveStaff } from "@/lib/staffServerStore";
import {
  QUALITATIVE_ITEM_LABELS,
  TEAM_LABELS,
  defaultGokyuForStage,
  salaryForGokyu,
  stageForGrade,
  teamCodeForDepartment,
} from "@/lib/evaluationConfig";

export async function isEvaluationAdmin(): Promise<boolean> {
  const session = await getEvaluationAccessSession();
  return canReadEvaluationContent(session?.role);
}

export async function assertEvaluationAdmin(): Promise<
  | { ok: true; session: { name: string; employeeId: string; role: EvaluationAccessRole | null } }
  | { ok: false; message: string }
> {
  const session = await getEvaluationAccessSession();
  if (!session || !canReadEvaluationContent(session.role)) {
    return { ok: false, message: "評価内容を閲覧できるのは承認者・開発者（閲覧のみ）のみです。" };
  }
  return { ok: true, session };
}

async function assertEvaluationEditor(): Promise<
  | { ok: true; session: { name: string; employeeId: string; role: EvaluationApprovalRole } }
  | { ok: false; message: string }
> {
  const auth = await assertEvaluationAdmin();
  if (!auth.ok) return auth;
  if (!canEditEvaluationContent(auth.session.role)) {
    return { ok: false, message: "開発者（閲覧のみ）は評価の変更・承認・共有・権限設定を実行できません。" };
  }
  return { ok: true, session: { ...auth.session, role: auth.session.role } };
}

export async function getEvaluationAccessSettingsAction() {
  const auth = await assertEvaluationEditor();
  if (!auth.ok) return auth;
  const [members, staff] = await Promise.all([getEvaluationAccess(), listStaff()]);
  return { ok: true as const, members, staff: staff.map(({ id, name }) => ({ id, name })) };
}

export async function saveEvaluationAccessSettingsAction(input: EvaluationAccessMember[]) {
  const auth = await assertEvaluationEditor();
  if (!auth.ok) return auth;
  let members: EvaluationAccessMember[];
  try {
    members = normalizeEvaluationAccess(input);
  } catch {
    return { ok: false as const, message: "権限の選択内容が不正です。" };
  }
  if (!members.some((member) => member.employeeId === auth.session.employeeId)) {
    return { ok: false as const, message: "操作中のご自身の権限は削除できません。他の権限者に依頼してください。" };
  }
  if (!members.some((member) => member.role === "primary") || !members.some((member) => member.role === "final")) {
    return { ok: false as const, message: "一次承認者と最終承認者をそれぞれ1名以上設定してください。" };
  }
  const staff = await listStaff();
  const validIds = new Set(staff.map((member) => member.id));
  const existingIds = new Set((await getEvaluationAccess()).map((member) => member.employeeId));
  if (members.some((member) => !validIds.has(member.employeeId) && !existingIds.has(member.employeeId))) {
    return { ok: false as const, message: "存在しないスタッフが選択されています。" };
  }
  try {
    await saveEvaluationAccess(members);
  } catch {
    return { ok: false as const, message: "権限の保存に失敗しました。再度お試しください。" };
  }
  revalidatePath("/evaluations");
  revalidatePath("/features");
  return { ok: true as const };
}

// ---- 期間 ----

export async function createEvaluationPeriodAction(
  year: number,
  cool: EvaluationCool
): Promise<
  { ok: true; period: EvaluationPeriod } | { ok: false; message: string }
> {
  const auth = await assertEvaluationEditor();
  if (!auth.ok) return auth;
  if (!Number.isInteger(year) || year < 2020 || year > 2100 || ![1, 2, 3].includes(cool)) {
    return { ok: false, message: "対象年・クールを正しく選択してください" };
  }

  const period = await saveEvaluationPeriod({ year, cool });
  revalidatePath("/evaluations");
  return { ok: true, period };
}

export async function listEvaluationPeriodsAction(): Promise<EvaluationPeriod[]> {
  if (!(await isEvaluationAdmin())) return [];
  return listEvaluationPeriods();
}

export async function saveEvaluationRosterOrderAction(orderedIds: string[]) {
  const auth = await assertEvaluationEditor();
  if (!auth.ok) return auth;
  const staff = await listStaff();
  const validIds = new Set(staff.map((member) => member.id));
  const order = Array.from(new Set(orderedIds.filter((id) => typeof id === "string" && validIds.has(id))));
  try {
    await saveEvaluationRosterOrder(order);
  } catch {
    return { ok: false as const, message: "並び順の保存に失敗しました" };
  }
  revalidatePath("/evaluations");
  return { ok: true as const, order };
}

// ---- 評価レコード ----

function parseNumber(value: string | undefined | null): number {
  if (!value) return 0;
  const m = String(value).replace(/[¥,]/g, "").match(/-?\d+(\.\d+)?/);
  return m ? parseFloat(m[0]) : 0;
}

function parseOptionalNumber(value: string | undefined | null): number | undefined {
  if (value === undefined || value === null || !String(value).trim()) return undefined;
  const match = String(value).replace(/[¥,]/g, "").match(/-?\d+(\.\d+)?/);
  return match ? Number(match[0]) : undefined;
}

function firstNumber(...values: (string | undefined)[]): number {
  for (const value of values) {
    const parsed = parseOptionalNumber(value);
    if (parsed !== undefined) return parsed;
  }
  return 0;
}

export async function getEvaluationRecordsAction(
  periodId?: string
): Promise<EvaluationRecord[]> {
  const auth = await assertEvaluationAdmin();
  if (!auth.ok) return [];
  const records = await listEvaluationRecords(periodId);
  // スタッフマスター由来の情報（名前・グレード・チーム・現状ランク）を常に最新化する
  const staff = await listStaff();
  const staffById = new Map(staff.map((s) => [s.id, s]));
  const dirty: EvaluationRecord[] = [];
  for (const r of records) {
    const emp = staffById.get(r.employeeId);
    if (!emp) continue;
    const teamCode = teamCodeForDepartment(emp.team || emp.department);
    const next: EvaluationRecord = {
      ...r,
      employeeName: emp.name,
      teamCode,
      teamLabel: TEAM_LABELS[teamCode],
      stageGrade: (emp.grade || "-").trim(),
      currentRank: r.currentRank || emp.evaluationRank || "B",
    };
    if (
      next.employeeName !== r.employeeName ||
      next.teamCode !== r.teamCode ||
      next.teamLabel !== r.teamLabel ||
      next.stageGrade !== r.stageGrade ||
      next.currentRank !== r.currentRank
    ) {
      Object.assign(r, next);
      dirty.push(r);
    }
  }
  if (dirty.length > 0 && canEditEvaluationContent(auth.session.role)) {
    await Promise.all(dirty.map((r) => saveEvaluationRecord(r)));
  }
  return records;
}

/**
 * 期間の評価レコードを全スタッフ分自動生成・更新する。
 * - 定量: 期間内の各月の承認済み定量目標シートから月ごとに全社/個人(チーム)の目標値・結果値を取込
 * - 定性: 期間内の各月の承認済み定性目標シートから能力項目①〜⑤の評価（一次評価優先、なければ自己評価）を取込
 * - 既存レコードは、未入力の月のみ補完し、手動入力済みの値は上書きしない。
 *   スタッフマスター由来の情報（名前・グレード・チーム・現ランク）は最新化する。
 */
export async function generateEvaluationRecordsAction(
  periodId: string
): Promise<
  { ok: true; created: number; updated: number } | { ok: false; message: string }
> {
  const auth = await assertEvaluationEditor();
  if (!auth.ok) return auth;

  const period = await getEvaluationPeriod(periodId);
  if (!period) return { ok: false, message: "対象期間が見つかりません" };

  const staff = await listStaff();
  const existing = await listEvaluationRecords(periodId);
  const existingByEmployee = new Map(existing.map((r) => [r.employeeId, r]));

  // 期間内の承認済み目標シートを「種別×従業員×月」ごとの最新1件に整理
  const allGoalRecords = await listNavigatorRecords({ includeAll: true });
  const latestByKindEmployeeMonth = new Map<string, typeof allGoalRecords[number]>();
  for (const r of allGoalRecords) {
    if (r.status !== "approved") continue;
    const ym = periodFromTitle(r.title);
    if (!ym || !period.months.includes(ym)) continue;
    const key = `${r.kind}::${r.employeeId || r.ownerId}::${ym}`;
    const prev = latestByKindEmployeeMonth.get(key);
    if (!prev || r.updatedAt > prev.updatedAt) latestByKindEmployeeMonth.set(key, r);
  }

  /** 従業員×月の承認済みシート（quantitative / qualitative） */
  function sheetFor(kind: string, employeeId: string, ym: string) {
    return latestByKindEmployeeMonth.get(`${kind}::${employeeId}::${ym}`);
  }

  /** 定量の月別エントリをシートから取り出す。明示された0も欠落させない。 */
  function quantEntriesFromSheet(answers: Record<string, string>) {
    return {
      company: {
        target: parseNumber(answers.company_value),
        result: parseNumber(answers.company_result),
      },
      personal: {
        target: parseNumber(answers.personal_value),
        result: firstNumber(answers.personal_result, answers.monthly_result1),
      },
      team: {
        target: firstNumber(answers.team_value, answers.team_deadline),
        result: firstNumber(answers.team_result, answers.monthly_result1),
      },
    };
  }

  /** 定性の能力項目①〜⑤の点数をシートから取り出す（一次評価優先、なければ自己評価） */
  function qualScoresFromSheet(answers: Record<string, string>): number[] {
    return [1, 2, 3, 4, 5].map((n) => {
      const first = parseNumber(answers[`q_first_${n}`]);
      if (first > 0) return 10;
      const self = parseNumber(answers[`q_self_${n}`]);
      if (self > 0) return 10;
      return 0;
    });
  }

  const now = new Date().toISOString();
  const newRecords: EvaluationRecord[] = [];
  const updatedRecords: EvaluationRecord[] = [];
  let updatedCount = 0;

  for (const emp of staff) {
    // 退職者は対象外
    if ((emp.employmentType || "").includes("退職")) continue;

    const stageGrade = (emp.grade || "-").trim();
    const stage = stageForGrade(stageGrade);
    const teamCode = teamCodeForDepartment(emp.team || emp.department);
    const teamLabel = TEAM_LABELS[teamCode];

    const existingRecord = existingByEmployee.get(emp.id);

    // ---- スタッフマスター由来のフィールド ----
    const staffFields = {
      employeeName: emp.name,
      teamCode,
      teamLabel,
      stageGrade,
      currentRank: existingRecord?.currentRank || emp.evaluationRank || "B",
    };

    // ---- 月別データをシートから収集 ----
    const companyMonthly: Record<string, { target: number; result: number }> = {};
    const personalMonthly: Record<string, { target: number; result: number }> = {};
    const teamMonthly: Record<string, { target: number; result: number }> = {};
    const qualMonthly: Record<number, Record<string, number>> = {};
    const sourceRecordIds: string[] = [];
    for (const ym of period.months) {
      const quantSheet = sheetFor("quantitative", emp.id, ym);
      if (quantSheet) {
        sourceRecordIds.push(quantSheet.id);
        const entries = quantEntriesFromSheet(quantSheet.answers || {});
        companyMonthly[ym] = entries.company;
        personalMonthly[ym] = entries.personal;
        teamMonthly[ym] = entries.team;
      }
      const qualSheet = sheetFor("qualitative", emp.id, ym);
      if (qualSheet) {
        sourceRecordIds.push(qualSheet.id);
        const scores = qualScoresFromSheet(qualSheet.answers || {});
        scores.forEach((score, i) => {
          if (!qualMonthly[i]) qualMonthly[i] = {};
          qualMonthly[i][ym] = score;
        });
      }
    }

    if (!existingRecord) {
      // ---- 新規作成 ----
      const currentGokyu = defaultGokyuForStage(stage);
      const currentSalary = salaryForGokyu(stage, currentGokyu);
      newRecords.push({
        id: crypto.randomUUID(),
        periodId,
        employeeId: emp.id,
        ...staffFields,
        currentGokyu,
        currentSalary,
        quantitative: {
          companyMonthly,
          otherMonthly: {},
          personalMonthly,
          teamMonthly,
          sourceRecordIds,
        },
        qualitative: [0, 1, 2, 3, 4].map((i) => ({
          label: QUALITATIVE_ITEM_LABELS[i],
          monthlyScores: qualMonthly[i] || {},
        })),
        adjustment: 0,
        status: "draft",
        createdAt: now,
        updatedAt: now,
      });
      continue;
    }

    // ---- 既存レコードの更新（未入力のみ補完・手動値は保持） ----
    let changed = false;
    const next: EvaluationRecord = { ...existingRecord };

    if (
      next.employeeName !== staffFields.employeeName ||
      next.teamCode !== staffFields.teamCode ||
      next.teamLabel !== staffFields.teamLabel ||
      next.stageGrade !== staffFields.stageGrade
    ) {
      Object.assign(next, staffFields, {
        currentRank: next.currentRank || staffFields.currentRank,
      });
      changed = true;
    }

    const q = next.quantitative;
    const existingPersonal = q.personalMonthly || {};
    const existingTeam = q.teamMonthly || {};
    q.personalMonthly = existingPersonal;
    q.teamMonthly = existingTeam;
    for (const ym of period.months) {
      if (!q.companyMonthly[ym] && companyMonthly[ym]) {
        q.companyMonthly[ym] = companyMonthly[ym];
        changed = true;
      }
      if (!existingPersonal[ym] && personalMonthly[ym]) {
        existingPersonal[ym] = personalMonthly[ym];
        changed = true;
      }
      if (!existingTeam[ym] && teamMonthly[ym]) {
        existingTeam[ym] = teamMonthly[ym];
        changed = true;
      }
    }
    const newSourceIds = sourceRecordIds.filter((id) => !q.sourceRecordIds.includes(id));
    if (newSourceIds.length > 0) {
      q.sourceRecordIds = [...q.sourceRecordIds, ...newSourceIds];
      changed = true;
    }

    // 定性: 5項目に正規化し、未入力の月のみ補完
    const qualitative = [0, 1, 2, 3, 4].map((i) => {
      const item = next.qualitative[i] || {
        label: QUALITATIVE_ITEM_LABELS[i],
        monthlyScores: {},
      };
      const monthlyScores = { ...item.monthlyScores };
      for (const ym of period.months) {
        if (monthlyScores[ym] === undefined && qualMonthly[i]?.[ym] !== undefined) {
          monthlyScores[ym] = qualMonthly[i][ym];
          changed = true;
        }
      }
      return { ...item, monthlyScores };
    });
    if (qualitative.length !== next.qualitative.length) changed = true;
    next.qualitative = qualitative;

    if (changed && next.status === "draft") {
      updatedRecords.push(next);
      updatedCount++;
    }
  }

  await Promise.all(newRecords.map((r) => saveEvaluationRecord(r)));
  await Promise.all(updatedRecords.map((r) => saveEvaluationRecord(r)));
  revalidatePath("/evaluations");
  return { ok: true, created: newRecords.length, updated: updatedCount };
}

export async function saveEvaluationRecordAction(
  record: EvaluationRecord
): Promise<{ ok: true; record: EvaluationRecord } | { ok: false; message: string }> {
  const auth = await assertEvaluationEditor();
  if (!auth.ok) return auth;

  const existing = await getEvaluationRecord(record.id);
  if (!existing) return { ok: false, message: "対象の評価レコードが見つかりません" };
  if (existing.status === "confirmed") {
    return { ok: false, message: "確定済みの評価は編集できません" };
  }
  for (const [itemIndex, item] of (record.qualitative || []).entries()) {
    for (const [month, score] of Object.entries(item.monthlyScores || {})) {
      const previous = existing.qualitative[itemIndex]?.monthlyScores?.[month];
      if (!Number.isFinite(score) || ((score !== 0 && score !== 10) && score !== previous)) {
        return { ok: false, message: "定性評価は0または10から選択してください" };
      }
    }
  }
  const monthlyGroups = [
    record.quantitative?.companyMonthly,
    record.quantitative?.otherMonthly,
    record.quantitative?.personalMonthly,
    record.quantitative?.teamMonthly,
  ];
  if (monthlyGroups.some((group) => Object.values(group || {}).some((entry) =>
    !Number.isFinite(entry.target) || !Number.isFinite(entry.result)
  ))) {
    return { ok: false, message: "定量目標の数値が不正です" };
  }
  // 期間・従業員などキー項目は既存値を維持（不正な書き換え防止）
  const next = await saveEvaluationRecord({
    ...record,
    periodId: existing.periodId,
    employeeId: existing.employeeId,
    employeeName: existing.employeeName,
    status: "draft",
    primaryApprovedAt: undefined,
    primaryApprovedBy: undefined,
    returnedAt: existing.returnedAt,
    returnedBy: existing.returnedBy,
    confirmedAt: undefined,
    confirmedBy: undefined,
    finalSalary: undefined,
    finalResult: undefined,
    finalComment: existing.finalComment,
    sharedAt: undefined,
    sharedBy: undefined,
    createdAt: existing.createdAt,
  });
  revalidatePath("/evaluations");
  revalidatePath("/mypage");
  return { ok: true, record: next };
}

export async function finalizeEvaluationRecordAction(
  recordId: string,
  finalComment = "",
): Promise<{ ok: true; record: EvaluationRecord } | { ok: false; message: string }> {
  const auth = await assertEvaluationEditor();
  if (!auth.ok) return auth;

  const existing = await getEvaluationRecord(recordId);
  if (!existing) return { ok: false, message: "対象の評価レコードが見つかりません" };
  const nextStatus = nextEvaluationApprovalStatus(existing.status, auth.session.role);
  if (!nextStatus) {
    if (existing.status === "confirmed") return { ok: false, message: "すでに最終承認済みです" };
    if (!auth.session.role) return { ok: false, message: "このアカウントには承認権限がありません" };
    if (existing.status === "draft") return { ok: false, message: "一次承認者のみ承認できます" };
    return { ok: false, message: "最終承認者のみ承認できます" };
  }

  const now = new Date().toISOString();
  if (nextStatus === "primary_approved") {
    const next = await saveEvaluationRecord({
      ...existing,
      status: nextStatus,
      primaryApprovedAt: now,
      primaryApprovedBy: auth.session.name,
      returnedAt: undefined,
      returnedBy: undefined,
    });
    revalidatePath("/evaluations");
    return { ok: true, record: next };
  }

  const { computeEvaluation } = await import("@/lib/evaluationEngine");
  const period = await getEvaluationPeriod(existing.periodId);
  if (!period) return { ok: false, message: "対象期間が見つかりません" };
  const computed = computeEvaluation(existing, period.months);

  // 最終承認時、スタッフマスターの評価ランクを新しいランクに更新する
  try {
    const emp = await getStaff(existing.employeeId);
    if (emp && emp.evaluationRank !== computed.rank.rank) {
      await saveStaff({ ...emp, evaluationRank: computed.rank.rank });
      revalidatePath("/employees");
      revalidatePath(`/employees/${emp.id}`);
    }
  } catch {
    // スタッフマスター更新の失敗は評価確定自体は止めない
  }

  const next = await saveEvaluationRecord({
    ...existing,
    status: "confirmed",
    currentRank: existing.currentRank,
    finalSalary: computed.finalSalary,
    finalResult: createFinalEvaluationResult(computed),
    finalComment: typeof finalComment === "string" ? finalComment.trim().slice(0, 4000) : "",
    sharedAt: undefined,
    sharedBy: undefined,
    confirmedAt: now,
    confirmedBy: auth.session.name,
  });
  revalidatePath("/evaluations");
  revalidatePath("/mypage");
  return { ok: true, record: next };
}

export async function shareEvaluationRecordAction(
  recordId: string,
): Promise<{ ok: true; record: EvaluationRecord } | { ok: false; message: string }> {
  const auth = await assertEvaluationEditor();
  if (!auth.ok) return auth;
  if (auth.session.role !== "final") return { ok: false, message: "最終承認者のみ本人に共有できます" };
  const existing = await getEvaluationRecord(recordId);
  if (!existing) return { ok: false, message: "対象の評価レコードが見つかりません" };
  if (existing.sharedAt) return { ok: true, record: existing };
  let shareTarget = existing;
  if (!shareTarget.finalResult && shareTarget.status === "confirmed") {
    const { computeEvaluation } = await import("@/lib/evaluationEngine");
    const period = await getEvaluationPeriod(shareTarget.periodId);
    const computed = computeEvaluation(shareTarget, period?.months ?? []);
    shareTarget = {
      ...shareTarget,
      finalResult: { ...createFinalEvaluationResult(computed), finalSalary: shareTarget.finalSalary ?? computed.finalSalary },
    };
  }
  let next: EvaluationRecord;
  try {
    next = shareableEvaluationRecord(shareTarget, auth.session.role, auth.session.name, new Date().toISOString());
  } catch (error) {
    return { ok: false, message: error instanceof Error ? error.message : "共有できません" };
  }
  await saveEvaluationRecord(next);
  try {
    await saveEvaluationNotification(createEvaluationShareNotification(next));
  } catch {
    await saveEvaluationRecord(existing);
    return { ok: false, message: "通知の作成に失敗したため共有できませんでした" };
  }
  revalidatePath("/evaluations");
  revalidatePath("/mypage");
  return { ok: true, record: next };
}

export async function reopenEvaluationRecordAction(
  recordId: string
): Promise<{ ok: true; record: EvaluationRecord } | { ok: false; message: string }> {
  const auth = await assertEvaluationEditor();
  if (!auth.ok) return auth;
  if (auth.session.role !== "final") return { ok: false, message: "最終承認者のみ確定を取り消せます" };

  const existing = await getEvaluationRecord(recordId);
  if (!existing) return { ok: false, message: "対象の評価レコードが見つかりません" };

  const next = await saveEvaluationRecord({
    ...existing,
    status: "draft",
    primaryApprovedAt: undefined,
    primaryApprovedBy: undefined,
    returnedAt: new Date().toISOString(),
    returnedBy: auth.session.name,
    finalSalary: undefined,
    finalResult: undefined,
    sharedAt: undefined,
    sharedBy: undefined,
    confirmedAt: undefined,
    confirmedBy: undefined,
  });
  revalidatePath("/evaluations");
  revalidatePath("/mypage");
  return { ok: true, record: next };
}

export type EvaluationStaffInfo = {
  id: string;
  name: string;
  photo: string;
  employmentType: string;
};

export type EvaluationApproverInfo = {
  employeeId: string;
  name: string;
  photo: string;
};

/** 現在フォーカス中の期間とその評価レコードを一括取得（ページ初期表示用） */
export async function getEvaluationPageDataAction(): Promise<{
  periods: EvaluationPeriod[];
  records: EvaluationRecord[];
  currentPeriodId: string | null;
  isAdmin: boolean;
  staff: EvaluationStaffInfo[];
  order: string[];
  primaryApprovers: EvaluationApproverInfo[];
  finalApprovers: EvaluationApproverInfo[];
}> {
  const isAdmin = await isEvaluationAdmin();
  if (!isAdmin) {
    return {
      periods: [], records: [], currentPeriodId: null, isAdmin, staff: [], order: [],
      primaryApprovers: [], finalApprovers: [],
    };
  }

  const [periods, staff, access, order] = await Promise.all([
    listEvaluationPeriods(),
    listStaff(),
    getEvaluationAccess(),
    getEvaluationRosterOrder(),
  ]);
  const currentPeriodId = periods[0]?.id ?? null;
  const records = currentPeriodId ? await getEvaluationRecordsAction(currentPeriodId) : [];
  const staffInfo = staff.map((member) => ({
    id: member.id,
    name: member.name,
    photo: member.photo || "",
    employmentType: member.employmentType || "",
  }));
  const staffById = new Map(staff.map((member) => [member.id, member]));
  const approvers = (role: EvaluationApprovalRole) => access
    .filter((member) => member.role === role)
    .map((member) => ({
      employeeId: member.employeeId,
      name: staffById.get(member.employeeId)?.name || member.employeeId,
      photo: staffById.get(member.employeeId)?.photo || "",
    }));
  return {
    periods,
    records,
    currentPeriodId,
    isAdmin,
    staff: staffInfo,
    order,
    primaryApprovers: approvers("primary"),
    finalApprovers: approvers("final"),
  };
}
