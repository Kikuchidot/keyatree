import assert from "node:assert/strict";
import test from "node:test";
import { publicNavigatorRecord, withoutGoalGrades, withoutGrade } from "../../lib/gradePrivacy.ts";

test("public staff data excludes grade without mutating stored staff", () => {
  const staff = { id: "s1", name: "テスト", grade: "M2", position: "主任" };
  assert.deepEqual(withoutGrade(staff), { id: "s1", name: "テスト", position: "主任" });
  assert.equal(staff.grade, "M2");
});

test("goal records exclude grade and stage from answers and edit history", () => {
  const record = {
    id: "r1",
    ownerId: "s1",
    kind: "qualitative",
    employeeId: "s1",
    employeeName: "テスト",
    department: "管理部",
    title: "目標",
    status: "approved",
    answers: { name: "テスト", grade: "M2", stage: "Stage 2", goal: "目標" },
    fieldEdits: {
      grade: { value: "M3", byId: "a1", byName: "承認者", at: "now" },
      goal: { value: "更新目標", byId: "a1", byName: "承認者", at: "now" },
    },
    tempEdit: {
      byId: "a1",
      byName: "承認者",
      at: "now",
      originals: { grade: "M2", stage: "Stage 2", goal: "目標" },
    },
    createdAt: "now",
    updatedAt: "now",
  };
  const safe = publicNavigatorRecord(record);
  assert.deepEqual(safe.answers, { name: "テスト", goal: "目標" });
  assert.deepEqual(Object.keys(safe.fieldEdits), ["goal"]);
  assert.deepEqual(safe.tempEdit.originals, { goal: "目標" });
  assert.equal(record.answers.grade, "M2");
  assert.equal(record.tempEdit.originals.stage, "Stage 2");
});

test("editing input cannot add grade or stage fields", () => {
  assert.deepEqual(withoutGoalGrades({ grade: "S1", stage: "Stage 1", goal: "目標" }), { goal: "目標" });
});
