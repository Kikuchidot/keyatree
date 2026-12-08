import type { Metadata } from "next";
import Link from "next/link";
import GoalWorkflowEditor from "@/components/goal-navigator/GoalWorkflowEditor";
import { getMyNavigatorRecords } from "@/lib/goalNavigatorActions";
import { getServerSession } from "@/lib/goalNavigatorStore";
import { getGoalEditor } from "@/lib/goalWorkflowService";
import { goalStatusLabel, isGoalPeriod, todayJst } from "@/lib/quantitativeGoalWorkflow";

export const metadata: Metadata = { title: "定性目標設定ナビゲーター" };

export default async function QualitativeGoalNavigatorPage({ searchParams }: { searchParams: Promise<{ period?: string }> }) {
  const params = await searchParams;
  const currentPeriod = todayJst().slice(0, 7);
  const period = isGoalPeriod(params.period) ? params.period : currentPeriod;
  const session = await getServerSession();
  const view = session?.id && isGoalPeriod(params.period) ? await getGoalEditor("qualitative", session, null, period) : null;
  const records = view ? [] : await getMyNavigatorRecords("qualitative");

  return (
    <main className="mx-auto max-w-5xl space-y-5 px-4 py-6">
      <header className="rounded-2xl bg-gradient-to-r from-blue-700 to-indigo-700 p-5 text-white">
        <p className="text-xs font-semibold uppercase tracking-wide text-indigo-100">Qualitative Goal Navigator</p>
        <h1 className="mt-1 text-xl font-black sm:text-2xl">定性目標設定ナビゲーター</h1>
        <p className="mt-2 text-sm text-indigo-50">対象月ごとに、目標設定から振り返り・承認まで進めます。</p>
      </header>
      <nav className="flex flex-wrap gap-4 text-sm font-bold text-indigo-800">
        {view && <Link href="/qualitative-goal-navigator">← 定性ナビに戻る</Link>}
        <Link href="/qualitative-goal-navigator/history">保存履歴</Link>
        <Link href={`/approvals/goal-navigators?kind=qualitative&period=${period}`}>承認一覧</Link>
      </nav>
      {!session?.id ? <p className="rounded-xl border bg-white p-4 text-sm">シートを開くには<Link href="/login" className="font-bold underline">ログイン</Link>してください。</p> : (
        <>
          <form action="/qualitative-goal-navigator" method="get" className="flex flex-wrap items-end gap-3 rounded-xl border bg-white p-4">
            <label className="text-sm font-bold text-gray-700">対象月<input name="period" type="month" defaultValue={period} placeholder="YYYY-MM" pattern="20[0-9]{2}-(0[1-9]|1[0-2])" required className="mt-1 block rounded-lg border border-gray-300 px-2 py-1.5" /></label>
            <button className="rounded-xl bg-indigo-700 px-4 py-2 text-sm font-bold text-white">シートを開く</button>
          </form>
          {view?.ok ? <GoalWorkflowEditor key={period} initialView={view.view} /> : view ? <p role="alert">{view.message}</p> : (
            <section className="space-y-2 rounded-xl border bg-white p-4">
              <h2 className="font-bold text-gray-800">これまでの記録</h2>
              {!records.length && <p className="text-sm text-gray-600">保存したシートはありません。</p>}
              {records.map((record) => (
                <Link key={record.id} href={`/my-goals/${encodeURIComponent(record.id)}`} className="flex flex-wrap justify-between gap-2 rounded-lg border p-3 text-sm hover:bg-indigo-50">
                  <span className="font-bold text-gray-800">{record.title}</span>
                  <span className="font-semibold text-indigo-800">{goalStatusLabel(record)}</span>
                </Link>
              ))}
            </section>
          )}
        </>
      )}
    </main>
  );
}
