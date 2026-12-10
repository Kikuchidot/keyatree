import type { NavigatorRecord } from "@/lib/goalNavigatorStore";
import { getGoalWorkflow } from "@/lib/quantitativeGoalWorkflow";

export function isLegacyGoalPending(record: NavigatorRecord) {
  return (record.kind === "quantitative" || record.kind === "qualitative") &&
    record.status === "submitted" && !getGoalWorkflow(record);
}

export function legacyGoalReviewUpdate(
  record: NavigatorRecord, decision: "approve" | "reject", comment: string, reviewer: string, now: string,
): NavigatorRecord | null {
  if (!isLegacyGoalPending(record) || (decision === "reject" && !comment.trim())) return null;
  return {
    ...record,
    status: decision === "approve" ? "approved" : "rejected",
    ...(decision === "approve" ? { approvedAt: now, approvedBy: reviewer } : {}),
    ...(comment.trim() ? { reviewComment: comment.trim() } : {}),
    updatedAt: now,
    reviewedAt: now,
    reviewedBy: reviewer,
  };
}
