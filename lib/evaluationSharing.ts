import type { EvaluationComputed } from "@/lib/evaluationEngine";
import type { EvaluationNotification, EvaluationRecord } from "@/lib/evaluationStore";
import type { EvaluationAccessRole, EvaluationApprovalRole } from "@/lib/evaluationApproval";

export type FinalEvaluationResult = {
  totalScore: number;
  rank: string;
  newGokyu: number;
  resultSalary: number;
  finalSalary: number;
};

export type SharedEvaluation = {
  id: string;
  periodLabel: string;
  employeeId: string;
  employeeName: string;
  result: FinalEvaluationResult;
  finalComment: string;
  sharedAt: string;
};

export function canViewEvaluationContent(role: EvaluationAccessRole | null | undefined): boolean {
  return role === "primary" || role === "final" || role === "viewer";
}

export function createFinalEvaluationResult(computed: EvaluationComputed): FinalEvaluationResult {
  return {
    totalScore: computed.totalScore,
    rank: computed.rank.rank,
    newGokyu: computed.newGokyu,
    resultSalary: computed.resultSalary,
    finalSalary: computed.finalSalary,
  };
}

export function shareableEvaluationRecord(
  record: EvaluationRecord,
  role: EvaluationApprovalRole | null,
  sharedBy: string,
  sharedAt: string,
): EvaluationRecord {
  if (role !== "final") throw new Error("最終承認者のみ本人に共有できます");
  if (record.status !== "confirmed" || !record.finalResult) throw new Error("最終承認後に共有できます");
  return { ...record, sharedAt, sharedBy };
}

export function createEvaluationShareNotification(record: EvaluationRecord): EvaluationNotification {
  if (!record.sharedAt || record.status !== "confirmed") throw new Error("共有済みの評価ではありません");
  return {
    id: `evaluation-share-${record.id}`,
    employeeId: record.employeeId,
    recordId: record.id,
    title: "確定した人事評価が共有されました",
    createdAt: record.sharedAt,
  };
}

export function toSharedEvaluation(
  record: EvaluationRecord,
  periodLabel: string,
  employeeId: string,
): SharedEvaluation | null {
  if (record.employeeId !== employeeId || record.status !== "confirmed" || !record.sharedAt || !record.finalResult) {
    return null;
  }
  return {
    id: record.id,
    periodLabel,
    employeeId: record.employeeId,
    employeeName: record.employeeName,
    result: { ...record.finalResult },
    finalComment: record.finalComment ?? "",
    sharedAt: record.sharedAt,
  };
}
