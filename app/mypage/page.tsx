import Link from "next/link";
import { getVerifiedEvaluationSession } from "@/lib/evaluationAuth";
import { listEvaluationPeriods, listEvaluationRecords } from "@/lib/evaluationStore";
import { toSharedEvaluation } from "@/lib/evaluationSharing";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export default async function MyPage() {
  const session = await getVerifiedEvaluationSession();
  if (!session) {
    return (
      <main className="min-h-screen bg-gray-50 flex items-center justify-center px-4">
        <div className="bg-white rounded-2xl border p-8 text-center text-sm text-gray-600">再ログインしてください。</div>
      </main>
    );
  }
  const [records, periods] = await Promise.all([listEvaluationRecords(), listEvaluationPeriods()]);
  const periodLabels = new Map(periods.map((period) => [period.id, period.label]));
  const shared = records
    .map((record) => toSharedEvaluation(record, periodLabels.get(record.periodId) ?? record.periodId, session.employeeId))
    .filter((record) => record !== null)
    .sort((a, b) => b.sharedAt.localeCompare(a.sharedAt));

  return (
    <main className="min-h-screen bg-gray-50">
      <div className="max-w-4xl mx-auto px-4 py-10 space-y-6">
        <div className="flex items-end justify-between gap-4 flex-wrap">
          <div>
            <h1 className="text-2xl font-black text-gray-800">マイページ</h1>
            <p className="text-sm text-gray-500 mt-2">{session.name} さんに共有された確定評価</p>
          </div>
          <Link href={`/employees/${encodeURIComponent(session.employeeId)}`} className="text-sm font-bold text-emerald-700 border border-emerald-200 bg-white rounded-lg px-4 py-2">
            プロフィールを見る
          </Link>
        </div>
        {shared.length === 0 ? (
          <section className="bg-white rounded-2xl border p-10 text-center">
            <h2 className="font-bold text-gray-700">共有された評価はありません</h2>
            <p className="text-sm text-gray-500 mt-2">最終承認後に承認者が共有すると、ここに表示されます。</p>
          </section>
        ) : shared.map((evaluation) => (
          <section key={evaluation.id} className="bg-white rounded-2xl border shadow-sm overflow-hidden">
            <div className="px-6 py-5 border-b bg-emerald-50">
              <p className="text-xs font-bold text-emerald-700">本人共有済みの確定評価</p>
              <h2 className="text-lg font-black text-gray-800 mt-1">{evaluation.periodLabel}</h2>
            </div>
            <div className="p-6 space-y-6">
              <dl className="grid grid-cols-2 sm:grid-cols-5 gap-3">
                {[
                  ["総合点", evaluation.result.totalScore],
                  ["獲得ランク", evaluation.result.rank],
                  ["新号俸", evaluation.result.newGokyu],
                  ["評価結果基本給", `${evaluation.result.resultSalary.toLocaleString()}円`],
                  ["確定基本給", `${evaluation.result.finalSalary.toLocaleString()}円`],
                ].map(([label, value]) => (
                  <div key={label} className="rounded-xl border p-3 text-center">
                    <dt className="text-[10px] font-bold text-gray-400">{label}</dt>
                    <dd className="text-lg font-black text-gray-800 mt-1">{value}</dd>
                  </div>
                ))}
              </dl>
              <div>
                <h3 className="text-sm font-black text-gray-800">最終コメント</h3>
                <p className="mt-2 rounded-xl bg-gray-50 border p-4 text-sm text-gray-700 whitespace-pre-wrap">{evaluation.finalComment || "コメントはありません"}</p>
              </div>
              <p className="text-xs text-gray-400">共有日: {new Intl.DateTimeFormat("ja-JP", { dateStyle: "medium", timeZone: "Asia/Tokyo" }).format(new Date(evaluation.sharedAt))}</p>
            </div>
          </section>
        ))}
      </div>
    </main>
  );
}
