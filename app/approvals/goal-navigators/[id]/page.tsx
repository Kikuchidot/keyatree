import Link from "next/link";
import LegacyGoalReview from "../_components/LegacyGoalReview";
import { isLegacyGoalPending } from "@/lib/legacyGoalReview";
import { getGoalWorkflow } from "@/lib/quantitativeGoalWorkflow";
import GoalWorkflowEditor from "@/components/goal-navigator/GoalWorkflowEditor";
import { getServerSession } from "@/lib/goalNavigatorStore";
import { getGoalEditor } from "@/lib/goalWorkflowService";
import ProgressPanel from "@/components/goal-navigator/ProgressPanel";
import ItemCommentPanel from "@/components/goal-navigator/ItemCommentPanel";
import { getNavigatorRecordDetail } from "@/lib/goalNavigatorActions";

export const dynamic = "force-dynamic";
export const revalidate = 0;

function formatDate(iso?: string) {
  if (!iso) return "-";
  const date = new Date(iso);
  return `${date.getFullYear()}/${String(date.getMonth() + 1).padStart(2, "0")}/${String(date.getDate()).padStart(2, "0")} ${String(date.getHours()).padStart(2, "0")}:${String(date.getMinutes()).padStart(2, "0")}`;
}





export default async function GoalNavigatorApprovalDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const result = await getNavigatorRecordDetail(id);

  if (!result.ok) {
    return (
      <div className="min-h-screen bg-gray-50">
        <main className="mx-auto max-w-3xl px-4 py-10">
          <div className="rounded-2xl border bg-white p-10 text-center shadow-sm">
            <p className="text-sm font-medium text-gray-500">{result.message}</p>
            <Link
              href="/approvals/goal-navigators"
              className="mt-4 inline-flex rounded-xl border border-gray-200 px-4 py-2 text-sm font-bold text-gray-700 transition hover:bg-gray-50"
            >
              承認一覧へ戻る
            </Link>
          </div>
        </main>
      </div>
    );
  }

  const { record } = result;
  const session = await getServerSession();
  const loaded = session?.id && await getGoalEditor(record.kind, session, id, null);

  return (
    <div className="min-h-screen bg-gray-50">
      <main className="mx-auto max-w-4xl space-y-5 px-4 py-6">
        <div>
          <Link
            href={`/approvals/goal-navigators?kind=${record.kind}${loaded && loaded.ok && loaded.view.period ? `&period=${loaded.view.period}` : ""}`}
            className="inline-flex items-center gap-1 text-sm font-bold text-gray-500 transition hover:text-gray-700"
          >
            ← 承認一覧へ戻る
          </Link>
        </div>

        <div className="rounded-2xl border bg-white p-5 shadow-sm">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-lg font-bold text-gray-800">{record.title}</h1>
            <span
              className={`inline-flex rounded-full px-2.5 py-1 text-xs font-bold ${
                record.kind === "quantitative"
                  ? "bg-emerald-50 text-emerald-700"
                  : "bg-indigo-50 text-indigo-700"
              }`}
            >
              {record.kind === "quantitative" ? "目標設定" : "定性目標"}
            </span>
          </div>
          <p className="mt-2 text-sm text-gray-600">
            {record.employeeName} / {record.department}
          </p>
          <div className="mt-1 flex flex-wrap gap-x-4 text-xs text-gray-400">
            <span>提出日 {formatDate(record.submittedAt || record.updatedAt)}</span>
            {record.approvedAt ? <span>承認日 {formatDate(record.approvedAt)}</span> : null}
            {record.approvedBy ? <span>承認者 {record.approvedBy}</span> : null}
          </div>
        </div>

        {result.canApprove && isLegacyGoalPending(record) && (
          <section aria-label="旧形式シートの承認" className="rounded-2xl border bg-white p-4 shadow-sm">
            <p className="text-sm font-bold text-gray-700">提出済み（旧形式）</p>
            <LegacyGoalReview recordId={record.id} revision={record.updatedAt} />
          </section>
        )}

        {loaded && loaded.ok ? <GoalWorkflowEditor key={getGoalWorkflow(record) ? record.id : `${record.id}:${record.updatedAt}`} initialView={loaded.view} /> : <p>シートを読み込めませんでした。</p>}

        <div id="goal-history" className="space-y-5">
          {(record.kind === "quantitative" || Boolean(record.itemComments?.length)) && <ItemCommentPanel
            recordId={record.id}
            comments={record.itemComments ?? []}
            canApprove={false}
            goals={[
              {
                target: "company",
                label: "① 全社定量目標",
                item: record.answers.company_item,
                deadline: record.answers.company_deadline,
                value: record.answers.company_value,
                progress: record.answers.company_progress,
                result: record.answers.company_result,
              },
              {
                target: "team",
                label: "② チーム定量目標",
                item: record.answers.team_item,
                deadline: record.answers.team_deadline,
                value: record.answers.team_value,
                progress: record.answers.team_progress,
                result: record.answers.team_result,
              },
              {
                target: "personal",
                label: "③ 個人定量目標",
                item: record.answers.personal_item,
                deadline: record.answers.personal_deadline,
                value: record.answers.personal_value,
                progress: record.answers.personal_progress,
                result: record.answers.personal_result,
              },
            ]}
          />}

          <ProgressPanel
            recordId={record.id}
            updates={record.progressUpdates ?? []}
            canWrite={false}
            canReply={false}
          />
        </div>
      </main>
    </div>
  );
}
