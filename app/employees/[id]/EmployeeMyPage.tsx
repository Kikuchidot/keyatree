"use client";

import { useEffect, useMemo, useState, type ReactNode } from "react";
import Link from "next/link";
import { getEmployee, Employee, normalizeEmployee } from "@/lib/mockData";
import EmployeeCard from "@/components/EmployeeCard";
import GreetingBanner from "@/components/GreetingBanner";
import type { NewsItem } from "@/lib/news";
import NewsTicker from "@/components/NewsTicker";
import TaskAlertPanel from "@/components/TaskAlertPanel";
import ChatUnreadPanel from "@/components/tasks/ChatUnreadPanel";
import MonthlyGoalCard from "@/components/MonthlyGoalCard";
import SeedGoalData from "@/components/goal-navigator/SeedGoalData";
import EmployeeMvgHistory from "@/components/mvg/EmployeeMvgHistory";
import EmailNotificationSettings from "@/components/EmailNotificationSettings";
import ApprovalNoticePanel from "@/components/goal-navigator/ApprovalNoticePanel";
import MvgCampaignBanner, { MvgVoteLink } from "@/components/mvg/MvgCampaignBanner";

type SessionInfo = {
  id?: string;
  employeeId?: string;
  permissionId?: string;
  name?: string;
};

export default function EmployeeMyPage({ id, session, news, sharedEvaluations }: { id: string; session: SessionInfo | null; news: NewsItem[]; sharedEvaluations: ReactNode }) {
  const [employee, setEmployee] = useState<Employee | null | undefined>(undefined);

  // 表示権限は署名済みサーバーセッションから判定する。
  const authorized = useMemo(() => {
    if (!session) return false;
    if (session.permissionId === "admin") return true;
    return !!session.employeeId && session.employeeId === id;
  }, [session, id]);

  useEffect(() => {
    if (!authorized) return;
    const staticEmp = getEmployee(id);
    if (staticEmp) {
      setEmployee(staticEmp);
      return;
    }
    fetch(`/api/staff/${encodeURIComponent(id)}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => setEmployee(data?.staff ? normalizeEmployee(data.staff) : null))
      .catch(() => setEmployee(null));
  }, [id, authorized]);

  if (!authorized) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <div className="bg-white rounded-2xl shadow-sm border p-10 text-center max-w-sm w-full mx-4">
          <p className="text-2xl font-black text-gray-700 mb-2">閲覧権限がありません</p>
          <p className="text-sm text-gray-500 mb-6">このスタッフ詳細ページは、ご本人または管理者のみが閲覧できます。</p>
          <Link href="/employees" className="inline-block text-sm bg-emerald-500 hover:bg-emerald-600 text-white font-bold px-5 py-2.5 rounded-xl transition">スタッフ一覧へ戻る</Link>
        </div>
      </div>
    );
  }

  if (employee === undefined) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <span className="w-8 h-8 border-2 border-emerald-200 border-t-emerald-500 rounded-full animate-spin" />
      </div>
    );
  }

  if (employee === null) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <div className="bg-white rounded-2xl shadow-sm border p-10 text-center max-w-sm w-full mx-4">
          <p className="text-2xl font-black text-gray-700 mb-2">スタッフが見つかりません</p>
          <p className="text-sm text-gray-500 mb-6">指定されたスタッフは存在しないか、削除された可能性があります。</p>
          <Link href="/employees" className="inline-block text-sm bg-emerald-500 hover:bg-emerald-600 text-white font-bold px-5 py-2.5 rounded-xl transition">スタッフ一覧へ戻る</Link>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50">
      <GreetingBanner employee={employee} />

      <NewsTicker items={news} />
      <div className="max-w-5xl mx-auto px-4 pt-4">
        <MvgCampaignBanner />
      </div>
      <TaskAlertPanel />
      <ChatUnreadPanel />

      <main className="max-w-5xl mx-auto px-4 py-6">
        <div className="flex flex-col md:flex-row gap-6">
          <aside className="md:w-64 flex-shrink-0 space-y-4">
            <div className="bg-white rounded-2xl shadow-sm border overflow-hidden">
              <EmployeeCard employee={employee} />
              <div className="px-5 pb-5">
                <MvgVoteLink />
              </div>
            </div>
          </aside>

          <div className="min-w-0 flex-1 space-y-5">
            {session?.id && session.employeeId === id && <EmailNotificationSettings />}
            <ApprovalNoticePanel employeeId={id} />
            <MonthlyGoalCard employeeId={employee.id} monthlyGoal={employee.monthlyGoal} employeeName={employee.name} />
            <SeedGoalData employeeId={id} />
            {sharedEvaluations}
            {session?.id && session.employeeId === id && <EmployeeMvgHistory key={id} employeeId={id} />}
          </div>
        </div>
      </main>
    </div>
  );
}
