import test from "node:test";
import assert from "node:assert/strict";
import { currentGoalStage, editableGoalFields, goalDeadline, goalStageEditable, goalValidation, needsSecondary, nextGoalStage, recordGoalPeriod, todayJst } from "../../lib/quantitativeGoalWorkflow.ts";
import { normalizeLegacyAnswers } from "../../lib/goalNavigatorLegacy.ts";

test("締切は対象月を基準とし、12月は翌年1月に繰り越す", () => {
  assert.deepEqual(["setup", "mid", "monthly", "primary", "secondary"].map(stage => goalDeadline("2026-12", stage)), ["2026-12-03", "2026-12-17", "2027-01-03", "2027-01-06", "2027-01-09"]);
  assert.equal(goalDeadline("2026-03", "secondary"), null);
  assert.equal(todayJst(new Date("2026-12-31T15:00:00Z")), "2027-01-01");
  assert.equal(recordGoalPeriod({ title: "2026年05月｜定量目標設定シート", quantitativeWorkflow: { period: "2026-04" } }), "2026-04");
  assert.deepEqual(Array.from({ length: 12 }, (_, index) => index + 1).filter(month => needsSecondary(`2026-${String(month).padStart(2, "0")}`)), [4, 8, 12]);
});

test("段階の遷移と編集者は対象月・役割で決まる", () => {
  const roles = ["owner", "primary", "secondary", "admin", "other"];
  for (const [stage, permitted] of Object.entries({ setup: "owner", mid: "owner", monthly: "owner", primary: "primary", secondary: "secondary", complete: null })) {
    for (const role of roles) {
      assert.equal(goalStageEditable(stage, "2026-04", { owner: role === "owner", primary: role === "primary", secondary: role === "secondary" }), role === permitted, `${stage}: ${role}`);
    }
  }
  assert.equal(goalStageEditable("secondary", "2026-05", { owner: false, primary: false, secondary: true }), false);
  assert.equal(goalStageEditable("primary", "2026-04", { owner: true, primary: true, secondary: false }), false);
  assert.deepEqual(["setup", "mid", "monthly", "primary", "secondary"].map(stage => nextGoalStage(stage, "2026-04")), ["mid", "monthly", "primary", "secondary", "complete"]);
  assert.equal(nextGoalStage("primary", "2026-05"), "complete");
});

test("提出検証では全必須欄、数値0、実在日、任意ペアを扱う", () => {
  for (const stage of ["setup", "mid", "monthly"]) {
    const fields = editableGoalFields(stage);
    const filled = Object.fromEntries(fields.filter(field => !field.partner).map(({ key, type }) => [key, type === "number" ? "0" : type === "date" ? "2028-02-29" : "テスト"]));
    assert.deepEqual(goalValidation(stage, filled), []);
    for (const { key, label } of fields.filter(field => !field.partner)) {
      assert.deepEqual(goalValidation(stage, { ...filled, [key]: " " }), [{ key, message: `${label}が未入力です` }]);
    }
    if (stage === "setup") {
      assert.deepEqual(goalValidation(stage, { ...filled, supporter1_2: "担当者" }), [{ key: "supporter1_2_date", message: "依頼日①2が未入力です" }]);
      assert.deepEqual(goalValidation(stage, { ...filled, entry_date: "2026-02-29" }), [{ key: "entry_date", message: "記入日を正しい日付で入力してください" }]);
      assert.equal(fields.some(field => field.key === "company_result"), false);
    }
  }
  assert.deepEqual(goalValidation("primary", {}), []);
  assert.deepEqual(goalValidation("secondary", {}), []);
  assert.equal(goalValidation("monthly", {}).filter(error => error.message.startsWith("結果数値")).length, 3);
});

test("旧シートの値を維持し、提出・承認履歴から段階を推測しない", () => {
  const legacy = { goal: "既存の目標", deadline: "2026-04-30", kr1: "既存の結果" };
  assert.equal(normalizeLegacyAnswers(legacy, "quantitative").company_item, legacy.goal);
  assert.equal(Object.hasOwn(legacy, "company_item"), false);
  assert.equal(currentGoalStage({ status: "draft" }), "setup");
  assert.equal(currentGoalStage({ status: "rejected" }), "setup");
  assert.equal(currentGoalStage({ status: "submitted" }), null);
  assert.equal(currentGoalStage({ status: "approved" }), null);
});
