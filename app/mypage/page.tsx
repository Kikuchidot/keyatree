import { redirect } from "next/navigation";
import { getServerSession } from "@/lib/goalNavigatorStore";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export default async function MyPage() {
  const session = await getServerSession();
  if (!session) redirect("/login?redirect=%2Fmypage");
  if (session.employeeId) redirect(`/employees/${encodeURIComponent(session.employeeId)}`);
  redirect("/employees");
}
