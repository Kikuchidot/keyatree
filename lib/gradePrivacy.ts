import type { NavigatorRecord } from "@/lib/goalNavigatorStore";

export function withoutGrade<T extends { grade?: unknown }>(value: T): Omit<T, "grade"> {
  const { grade: _grade, ...safe } = value;
  return safe;
}

export function withoutGoalGrades<T>(fields: Record<string, T>): Record<string, T> {
  const { grade: _grade, stage: _stage, ...safe } = fields;
  return safe;
}

export function publicNavigatorRecord(record: NavigatorRecord): NavigatorRecord {
  return {
    ...record,
    answers: withoutGoalGrades(record.answers),
    fieldEdits: record.fieldEdits ? withoutGoalGrades(record.fieldEdits) : undefined,
    tempEdit: record.tempEdit ? {
      ...record.tempEdit,
      originals: record.tempEdit.originals ? withoutGoalGrades(record.tempEdit.originals) : undefined,
    } : undefined,
  };
}
