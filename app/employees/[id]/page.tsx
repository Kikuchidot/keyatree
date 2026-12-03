import { publishedNews } from "@/lib/news";
import { listNews } from "@/lib/newsStore";
import SharedEvaluationsSection from "@/components/evaluations/SharedEvaluationsSection";
import { getServerSession } from "@/lib/goalNavigatorStore";
import EmployeeMyPage from "./EmployeeMyPage";

export default async function EmployeePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const session = await getServerSession();
  const allowed = session && (session.permissionId === "admin" || session.employeeId === id);
  const news = allowed ? await listNews().then((items) => publishedNews(items)).catch(() => {
    console.error("NEWS feed unavailable");
    return [];
  }) : [];
  return <EmployeeMyPage id={id} session={session} news={news} sharedEvaluations={<SharedEvaluationsSection employeeId={id} />} />;
}
