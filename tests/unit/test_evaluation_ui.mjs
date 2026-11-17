import assert from "node:assert/strict";
import test from "node:test";
import {
  getEvaluationRosterOrder,
  monthsForCool,
  monthsForQuarter,
  saveEvaluationRosterOrder,
} from "../../lib/evaluationStore.ts";
import { computeEvaluation } from "../../lib/evaluationEngine.ts";

const MONTHS = monthsForCool(2026, 1);

function recordWith(companyMonthly, otherMonthly = {}) {
  return {
    stageGrade: "S1",
    teamCode: "LT",
    currentGokyu: 25,
    currentSalary: 250000,
    quantitative: { companyMonthly, otherMonthly, sourceRecordIds: [] },
    qualitative: [],
    adjustment: 0,
  };
}

test("cool periods contain the specified four-month ranges", () => {
  assert.deepEqual(monthsForCool(2026, 1), ["2026-01", "2026-02", "2026-03", "2026-04"]);
  assert.deepEqual(monthsForCool(2026, 2), ["2026-05", "2026-06", "2026-07", "2026-08"]);
  assert.deepEqual(monthsForCool(2026, 3), ["2026-09", "2026-10", "2026-11", "2026-12"]);
});

test("legacy quarter month generation remains unchanged", () => {
  assert.deepEqual(monthsForQuarter(2026, 1), ["2026-01", "2026-02", "2026-03"]);
  assert.deepEqual(monthsForQuarter(2026, 4), ["2026-10", "2026-11", "2026-12"]);
});

test("explicit zero targets are retained and rates stay null instead of dividing by zero", () => {
  const result = computeEvaluation(recordWith({ "2026-01": { target: 0, result: 0 } }), MONTHS);
  assert.equal(result.monthlyCompanyRates[0], null);
  assert.equal(result.companySum.target, 0);
  assert.equal(result.companySum.result, 0);
  assert.equal(result.companyRate, null);
  assert.equal(result.companyPoints, 0);
  assert.ok(Number.isFinite(result.totalScore));
});

test("zero results produce a zero rate when the target is positive", () => {
  const result = computeEvaluation(recordWith({ "2026-01": { target: 100, result: 0 } }), MONTHS);
  assert.equal(result.monthlyCompanyRates[0], 0);
  assert.equal(result.companyRate, 0);
  assert.equal(result.companyPoints, 0);
});

test("team goals retain the existing other-goal weight calculation", () => {
  const result = computeEvaluation(
    recordWith(
      { "2026-01": { target: 100, result: 100 } },
      { "2026-01": { target: 200, result: 100 } },
    ),
    MONTHS,
  );
  assert.equal(result.weight.otherType, "team");
  assert.equal(result.otherRate, 50);
  assert.equal(result.otherPoints, 10);
  assert.equal(result.companyPoints, 10);
  assert.equal(result.quantPoints, 20);
});

test("separate personal and team goal data remains supported", () => {
  const record = recordWith({ "2026-01": { target: 100, result: 100 } });
  record.quantitative.personalMonthly = { "2026-01": { target: 100, result: 80 } };
  record.quantitative.teamMonthly = { "2026-01": { target: 100, result: 60 } };
  const result = computeEvaluation(record, MONTHS);
  assert.equal(result.personalRate, 80);
  assert.equal(result.teamRate, 60);
  assert.equal(result.otherRate, 70);
  assert.equal(result.otherPoints, 14);
});

test("record order persists through the development store", async () => {
  await saveEvaluationRosterOrder(["s_second", "s_first", "s_second"]);
  assert.deepEqual(await getEvaluationRosterOrder(), ["s_second", "s_first"]);
});
