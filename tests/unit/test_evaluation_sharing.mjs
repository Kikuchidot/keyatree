import assert from "node:assert/strict";
import test from "node:test";
import { nextEvaluationApprovalStatus } from "../../lib/evaluationApproval.ts";
import {
  canViewEvaluationContent,
  createEvaluationShareNotification,
  createFinalEvaluationResult,
  shareableEvaluationRecord,
  toSharedEvaluation,
} from "../../lib/evaluationSharing.ts";

function draftRecord() {
  return {
    id: "evaluation-1",
    periodId: "2026-q4",
    employeeId: "employee-1",
    employeeName: "本人",
    teamCode: "sales",
    teamLabel: "営業",
    stageGrade: "1",
    currentGokyu: 10,
    currentSalary: 250000,
    quantitative: { companyMonthly: {}, otherMonthly: {}, sourceRecordIds: ["internal-source"] },
    qualitative: [{ label: "内部項目", monthlyScores: {} }],
    adjustment: 0,
    status: "draft",
    primaryApprovedBy: "一次承認者",
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
  };
}

function finalResult() {
  return createFinalEvaluationResult({
    totalScore: 88,
    rank: { rank: "A" },
    newGokyu: 12,
    resultSalary: 270000,
    finalSalary: 275000,
  });
}

test("approvers and the developer viewer may view evaluation content", () => {
  assert.equal(canViewEvaluationContent("primary"), true);
  assert.equal(canViewEvaluationContent("final"), true);
  assert.equal(canViewEvaluationContent("viewer"), true);
  assert.equal(canViewEvaluationContent(null), false);
  assert.equal(canViewEvaluationContent(undefined), false);
});

test("an employee cannot view a draft or an unshared final evaluation", () => {
  const draft = draftRecord();
  assert.equal(toSharedEvaluation(draft, "2026 第4四半期", draft.employeeId), null);
  const confirmed = { ...draft, status: "confirmed", finalResult: finalResult() };
  assert.equal(toSharedEvaluation(confirmed, "2026 第4四半期", draft.employeeId), null);
});

test("only the final approver can share a confirmed evaluation", () => {
  const record = { ...draftRecord(), status: "confirmed", finalResult: finalResult() };
  assert.throws(() => shareableEvaluationRecord(record, "primary", "一次", "2026-11-01T00:00:00.000Z"));
  assert.throws(() => shareableEvaluationRecord(record, "viewer", "閲覧", "2026-11-01T00:00:00.000Z"));
  assert.throws(() => shareableEvaluationRecord({ ...record, status: "primary_approved" }, "final", "最終", "2026-11-01T00:00:00.000Z"));
  assert.equal(shareableEvaluationRecord(record, "final", "最終", "2026-11-01T00:00:00.000Z").sharedAt, "2026-11-01T00:00:00.000Z");
});

test("approval, sharing, notification, mypage projection, and other-user denial", () => {
  const draft = draftRecord();
  assert.equal(toSharedEvaluation(draft, "2026 第4四半期", draft.employeeId), null);
  const primaryStatus = nextEvaluationApprovalStatus(draft.status, "primary");
  assert.equal(primaryStatus, "primary_approved");
  const finalStatus = nextEvaluationApprovalStatus(primaryStatus, "final");
  assert.equal(finalStatus, "confirmed");
  const confirmed = {
    ...draft,
    status: finalStatus,
    finalResult: finalResult(),
    finalComment: "最終コメント",
    confirmedBy: "最終承認者",
  };
  assert.equal(toSharedEvaluation(confirmed, "2026 第4四半期", draft.employeeId), null);
  const shared = shareableEvaluationRecord(confirmed, "final", "最終承認者", "2026-11-01T00:00:00.000Z");
  const notification = createEvaluationShareNotification(shared);
  assert.equal(notification.employeeId, draft.employeeId);
  assert.equal(notification.recordId, draft.id);
  const own = toSharedEvaluation(shared, "2026 第4四半期", draft.employeeId);
  assert.deepEqual(Object.keys(own).sort(), ["employeeId", "employeeName", "finalComment", "id", "periodLabel", "result", "sharedAt"].sort());
  assert.equal(own.finalComment, "最終コメント");
  assert.equal("primaryApprovedBy" in own, false);
  assert.equal("confirmedBy" in own, false);
  assert.equal("quantitative" in own, false);
  assert.equal(toSharedEvaluation(shared, "2026 第4四半期", "another-employee"), null);
  const reopened = { ...shared, status: "draft", sharedAt: undefined, finalResult: undefined };
  assert.equal(toSharedEvaluation(reopened, "2026 第4四半期", draft.employeeId), null);
});
