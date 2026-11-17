export type EvaluationApprovalRole = "primary" | "final";
export type EvaluationAccessRole = EvaluationApprovalRole | "viewer";

export type EvaluationAccessMember = {
  employeeId: string;
  role: EvaluationAccessRole | null;
};

export type EvaluationApprovalStatus = "draft" | "primary_approved" | "confirmed";

export const DEFAULT_EVALUATION_ACCESS: readonly EvaluationAccessMember[] = [
  { employeeId: "s_oka", role: "primary" },
  { employeeId: "s_sugita", role: "primary" },
  { employeeId: "s_tani", role: "final" },
  { employeeId: "s_dev_tomo", role: "viewer" },
];

export function canReadEvaluationContent(role: EvaluationAccessRole | null | undefined): boolean {
  return role === "primary" || role === "final" || role === "viewer";
}

export function canEditEvaluationContent(role: EvaluationAccessRole | null | undefined): role is EvaluationApprovalRole {
  return role === "primary" || role === "final";
}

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
      if (typeof record.employeeId !== "string" || !["primary", "final", "viewer", null].includes(record.role as string | null)) {
        throw new Error("評価権限のデータが不正です");
      }
      member = { employeeId: record.employeeId, role: record.role as EvaluationAccessRole | null };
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
