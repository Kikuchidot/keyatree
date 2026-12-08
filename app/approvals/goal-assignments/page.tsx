import { canApprove, getServerSession } from "@/lib/goalNavigatorStore";
import { listStaff } from "@/lib/staffServerStore";
import GoalApprovalsPage from "../goal-navigators/_components/GoalApprovalsPage";
import { todayJst } from "@/lib/quantitativeGoalWorkflow";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export default async function GoalAssignmentsRoute() {
  const session = await getServerSession();
  if (!canApprove(session)) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <div className="bg-white rounded-2xl shadow-sm border p-10 text-center max-w-sm">
          <p className="text-sm text-gray-500">
            この画面は管理者・人事管理者のみ閲覧できます。
          </p>
        </div>
      </div>
    );
  }

  const staff = await listStaff();

  return (
    <GoalApprovalsPage
      isAdmin
      myEmployeeId={session?.employeeId}
      initialPeriod={todayJst().slice(0, 7)}
      initialStaff={staff.map((s) => ({
        id: s.id,
        name: s.name,
        photo: s.photo,
        team: s.team || s.department,
      }))}
    />
  );
}
