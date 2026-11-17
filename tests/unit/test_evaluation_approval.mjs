import assert from "node:assert/strict";
import test from "node:test";
import {
  DEFAULT_EVALUATION_ACCESS,
  canEditEvaluationContent,
  canReadEvaluationContent,
  nextEvaluationApprovalStatus,
  normalizeEvaluationAccess,
} from "../../lib/evaluationApproval.ts";

test("legacy access lists retain members and map the three initial roles", () => {
  const access = normalizeEvaluationAccess(["s_tani", "s_oka", "s_sugita", "s_existing"]);
  assert.deepEqual(access, [
    { employeeId: "s_tani", role: "final" },
    { employeeId: "s_oka", role: "primary" },
    { employeeId: "s_sugita", role: "primary" },
    { employeeId: "s_existing", role: null },
  ]);
  assert.deepEqual(normalizeEvaluationAccess(DEFAULT_EVALUATION_ACCESS), DEFAULT_EVALUATION_ACCESS);
});

test("only a primary approver may approve a draft", () => {
  for (const employeeId of ["s_oka", "s_sugita"]) {
    const member = DEFAULT_EVALUATION_ACCESS.find((entry) => entry.employeeId === employeeId);
    assert.equal(nextEvaluationApprovalStatus("draft", member?.role), "primary_approved");
  }
  assert.equal(nextEvaluationApprovalStatus("draft", "final"), null);
  assert.equal(nextEvaluationApprovalStatus("draft", null), null);
});

test("only a final approver may approve after primary approval", () => {
  const member = DEFAULT_EVALUATION_ACCESS.find((entry) => entry.employeeId === "s_tani");
  assert.equal(nextEvaluationApprovalStatus("primary_approved", member?.role), "confirmed");
  assert.equal(nextEvaluationApprovalStatus("primary_approved", "primary"), null);
  assert.equal(nextEvaluationApprovalStatus("primary_approved", null), null);
  assert.equal(nextEvaluationApprovalStatus("confirmed", "final"), null);
  assert.equal(nextEvaluationApprovalStatus("confirmed", "primary"), null);
});

test("the three initial users have only their designated approval capability", () => {
  const expectations = [
    ["s_oka", "primary_approved", null],
    ["s_sugita", "primary_approved", null],
    ["s_tani", null, "confirmed"],
  ];
  for (const [employeeId, fromDraft, fromPrimaryApproved] of expectations) {
    const member = DEFAULT_EVALUATION_ACCESS.find((entry) => entry.employeeId === employeeId);
    assert.equal(nextEvaluationApprovalStatus("draft", member?.role), fromDraft);
    assert.equal(nextEvaluationApprovalStatus("primary_approved", member?.role), fromPrimaryApproved);
    assert.equal(nextEvaluationApprovalStatus("confirmed", member?.role), null);
  }
  assert.equal(nextEvaluationApprovalStatus("draft", null), null);
  assert.equal(nextEvaluationApprovalStatus("primary_approved", null), null);
});

test("the developer viewer has read-only access without approval authority", () => {
  const member = DEFAULT_EVALUATION_ACCESS.find((entry) => entry.employeeId === "s_dev_tomo");
  assert.deepEqual(member, { employeeId: "s_dev_tomo", role: "viewer" });
  assert.equal(canReadEvaluationContent(member?.role), true);
  assert.equal(canEditEvaluationContent(member?.role), false);
  assert.equal(nextEvaluationApprovalStatus("draft", member?.role), null);
  assert.equal(nextEvaluationApprovalStatus("primary_approved", member?.role), null);
  assert.deepEqual(normalizeEvaluationAccess([member]), [member]);
});

test("malformed, duplicate, and unrecognized permissions fail closed", () => {
  for (const invalid of [null, {}, [""], ["s_oka", "s_oka"], [{ employeeId: "s_oka" }], [{ employeeId: "s_oka", role: "admin" }]]) {
    assert.throws(() => normalizeEvaluationAccess(invalid));
  }
});
