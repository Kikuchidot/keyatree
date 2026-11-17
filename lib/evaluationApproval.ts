export type EvaluationApprovalRole = "primary" | "final";

export type EvaluationAccessMember = {
  employeeId: string;
  role: EvaluationApprovalRole | null;
};

export type EvaluationApprovalStatus = "draft" | "primary_approved" | "confirmed";

export const DEFAULT_EVALUATION_ACCESS: readonly EvaluationAccessMember[] = [
  { employeeId: "s_oka", role: "primary" },
  { employeeId: "s_sugita", role: "primary" },
  { employeeId: "s_tani", role: "final" },
];

export function normalizeEvaluationAccess(value: unknown): EvaluationAccessMember[] {
  if (!Array.isArray(value)) throw new Error("評価権限のデータが不正です");

  const defaultRoles = new Map(DEFAULT_EVALUATION_ACCESS.map((member) => [member.employeeId, member.role]));
  const seen = new Set<string>();
  return value.map((item: unknown) => {
    let member: EvaluationAccessMember;
    if (typeof item === "string") {
      member = { employeeId: item, role: defaultRoles.get(item) ?? null };
    } else if (item && typeof item === "object" && !Array.isArray(item)) {
      const record = item as Record<string, unknown>;
      if (typeof record.employeeId !== "string" || !["primary", "final", null].includes(record.role as string | null)) {
        throw new Error("評価権限のデータが不正です");
      }
      member = { employeeId: record.employeeId, role: record.role as EvaluationApprovalRole | null };
    } else {
      throw new Error("評価権限のデータが不正です");
    }
    if (!member.employeeId.trim() || seen.has(member.employeeId)) {
      throw new Error("評価権限のデータが不正です");
    }
    seen.add(member.employeeId);
    return member;
  });
}

export function nextEvaluationApprovalStatus(
  status: EvaluationApprovalStatus,
  role: EvaluationApprovalRole | null | undefined,
): EvaluationApprovalStatus | null {
  if (status === "draft" && role === "primary") return "primary_approved";
  if (status === "primary_approved" && role === "final") return "confirmed";
  return null;
}
