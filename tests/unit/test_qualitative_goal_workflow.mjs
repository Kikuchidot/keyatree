import assert from "node:assert/strict";
import test from "node:test";
import { editableQualitativeGoalFields, invalidQualitativeChoice, qualitativeCompetencyOptions, qualitativeGoalValidation } from "../../lib/qualitativeGoalWorkflow.ts";
import { currentGoalStage, goalDeadline, goalStageEditable, goalStatusLabel, nextGoalStage, recordGoalPeriod } from "../../lib/quantitativeGoalWorkflow.ts";
import { normalizeLegacyAnswers } from "../../lib/goalNavigatorLegacy.ts";

function validAnswers(stage, selected = { q_comp_1: qualitativeCompetencyOptions[0], q_comp_4: qualitativeCompetencyOptions[1] }) {
  return { ...selected, ...Object.fromEntries(editableQualitativeGoalFields(stage, selected).filter(({ optional, partner }) => !optional && !partner).map(({ key, type }) => [key, type === "number" || type === "score" ? "0" : type === "date" ? "2028-02-29" : "テスト"])) };
}

test("定性: 設定・中間・月間は指定された必須欄を検証し、支援者2組目は対で任意", () => {
  for (const stage of ["setup", "mid", "monthly"]) {
    const answers = validAnswers(stage);
    assert.deepEqual(qualitativeGoalValidation(stage, answers), []);
    for (const field of editableQualitativeGoalFields(stage, answers).filter(({ optional, partner }) => !optional && !partner)) {
      assert.deepEqual(qualitativeGoalValidation(stage, { ...answers, [field.key]: "" }), [{ key: field.key, message: `${field.label}が未入力です` }]);
    }
  }
  const answers = validAnswers("setup", {});
  assert.deepEqual(qualitativeGoalValidation("setup", answers).map(({ key }) => key), ["q_comp_1"]);
  answers.q_comp_2 = qualitativeCompetencyOptions[0];
  answers.q_supporter_1_2 = "担当者";
  assert.deepEqual(qualitativeGoalValidation("setup", answers).map(({ key }) => key), ["q_supporter_date_1_2"]);
  answers.q_supporter_date_1_2 = "2026-02-29";
  assert.deepEqual(qualitativeGoalValidation("setup", answers), [{ key: "q_supporter_date_1_2", message: "依頼日①2を正しい日付で入力してください" }]);
});

test("定性: 自己・一次・二次評価は選択項目のみ必須、0/10だけ、メッセージは任意", () => {
  for (const [stage, prefix] of [["monthly", "self"], ["primary", "first"], ["secondary", "second"]]) {
    const answers = validAnswers(stage);
    const scores = editableQualitativeGoalFields(stage, answers).filter(({ type }) => type === "score");
    assert.deepEqual(scores.map(({ key }) => key), [`q_${prefix}_1`, `q_${prefix}_4`]);
    assert.deepEqual(qualitativeGoalValidation(stage, answers), []);
    assert.deepEqual(qualitativeGoalValidation(stage, { ...answers, [scores[0].key]: "5" }).map(({ key }) => key), [scores[0].key]);
    for (const bad of [" 0", "00", "5", "１０"]) assert.equal(invalidQualitativeChoice(scores[0], bad), true);
    for (const valid of ["", "0", "10"]) assert.equal(invalidQualitativeChoice(scores[0], valid), false);
    assert.deepEqual(qualitativeGoalValidation(stage, { ...answers, [scores[0].key]: "10" }), []);
  }
  assert.equal(invalidQualitativeChoice({ type: "competency" }, "偽の能力項目"), true);
});

test("定性: 既存レコードの値・状態を保持し、新しい段階と期限は対象月で判定", () => {
  const legacy = { status: "submitted", title: "2026年12月｜定性目標設定シート", answers: { competency: "旧能力項目", goal: "旧目標", action1: "既存行動" } };
  assert.equal(normalizeLegacyAnswers(legacy.answers, "qualitative").q_comp_1, "旧能力項目");
  assert.equal(Object.hasOwn(legacy.answers, "q_comp_1"), false);
  assert.equal(currentGoalStage(legacy), null);
  assert.equal(goalStatusLabel(legacy), "提出済み（旧形式）");
  const newRecord = { ...legacy, qualitativeWorkflow: { period: "2026-08", stage: "secondary", draftSavedAt: "2026-09-07T00:00:00Z" } };
  assert.equal(currentGoalStage(newRecord), "secondary");
  assert.equal(recordGoalPeriod(newRecord), "2026-08");
  assert.equal(goalStatusLabel(newRecord), "下書き保存 · 二次承認");
  assert.equal(goalDeadline("2026-12", "secondary"), "2027-01-09");
  assert.equal(nextGoalStage("primary", "2026-05"), "complete");
  assert.equal(goalStageEditable("primary", "2026-04", { owner: false, primary: false, secondary: true }), false);
});
