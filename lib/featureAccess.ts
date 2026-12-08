import "server-only";
import { isEvaluationAdmin } from "@/lib/evaluationActions";
import { getAccessibleFeatures, type FeatureAccess } from "@/lib/featureCatalog";
import { hasApproverAccess, isGoalAdmin } from "@/lib/goalAccess";
import { canApprove, getServerSession } from "@/lib/goalNavigatorStore";
import { isMvgAdmin } from "@/lib/mvgActions";
import { canManageNews } from "@/lib/newsAccess";
import { getStoredAccount } from "@/lib/staffServerStore";

export async function getFeatureCatalogForSession() {
  const session = await getServerSession();
  if (!session?.id) return null;
  const account = await getStoredAccount(session.id);
  if (!account?.isActive || account.id !== session.id || account.employeeId !== session.employeeId) return null;

  const access = new Set<FeatureAccess>();
  if (canManageNews(session) && canManageNews(account)) access.add("news");
  if (isGoalAdmin(session) && isGoalAdmin(account)) access.add("accounts");
  if (canApprove(session) && canApprove(account)) {
    access.add("masters");
    access.add("assignments");
  }
  const [approvals, mvg, evaluation] = await Promise.all([
    hasApproverAccess({ ...session, permissionId: access.has("accounts") ? session.permissionId : undefined }),
    isMvgAdmin(session.name).then((allowed) => allowed && isMvgAdmin(account.name)),
    isEvaluationAdmin(),
  ]);
  if (approvals) access.add("approvals");
  if (mvg) access.add("mvg");
  if (evaluation) access.add("evaluation");

  return { accountId: session.id, features: getAccessibleFeatures(access) };
}
