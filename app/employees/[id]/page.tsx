import SharedEvaluationsSection from "@/components/evaluations/SharedEvaluationsSection";
import { getServerSession } from "@/lib/goalNavigatorStore";
import EmployeeMyPage from "./EmployeeMyPage";

export default async function EmployeePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const session = await getServerSession();
  return <EmployeeMyPage id={id} session={session} sharedEvaluations={<SharedEvaluationsSection employeeId={id} />} />;
}
