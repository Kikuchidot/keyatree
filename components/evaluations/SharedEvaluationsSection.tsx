import { getVerifiedEvaluationSession } from "@/lib/evaluationAuth";
import { listEvaluationPeriods, listEvaluationRecords } from "@/lib/evaluationStore";
import { toSharedEvaluation } from "@/lib/evaluationSharing";

export default async function SharedEvaluationsSection({ employeeId }: { employeeId: string }) {
  const session = await getVerifiedEvaluationSession();
  if (!session || session.employeeId !== employeeId) return null;

  const [records, periods] = await Promise.all([listEvaluationRecords(), listEvaluationPeriods()]);
  const periodLabels = new Map(periods.map((period) => [period.id, period.label]));
  const shared = records
    .map((record) => toSharedEvaluation(record, periodLabels.get(record.periodId) ?? record.periodId, employeeId))
    .filter((record) => record !== null)
    .sort((a, b) => b.sharedAt.localeCompare(a.sharedAt));

  return (
    <section className="bg-white rounded-2xl border shadow-sm overflow-hidden" aria-labelledby="shared-evaluations-title">
      <div className="px-5 py-4 border-b bg-emerald-50">
        <h2 id="shared-evaluations-title" className="font-black text-gray-800">共有された評価</h2>
        <p className="text-xs text-gray-500 mt-1">最終承認後に共有された確定評価です。</p>
      </div>
      {shared.length === 0 ? (
        <p className="px-5 py-6 text-sm text-gray-500">共有された評価はありません。承認者が共有すると、ここに表示されます。</p>
      ) : shared.map((evaluation) => (
        <article key={evaluation.id} className="p-5 space-y-5 border-b last:border-b-0">
          <h3 className="text-lg font-black text-gray-800">{evaluation.periodLabel}</h3>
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
            <h4 className="text-sm font-black text-gray-800">最終コメント</h4>
            <p className="mt-2 rounded-xl bg-gray-50 border p-4 text-sm text-gray-700 whitespace-pre-wrap">{evaluation.finalComment || "コメントはありません"}</p>
          </div>
          <p className="text-xs text-gray-400">共有日: {new Intl.DateTimeFormat("ja-JP", { dateStyle: "medium", timeZone: "Asia/Tokyo" }).format(new Date(evaluation.sharedAt))}</p>
        </article>
      ))}
    </section>
  );
}
