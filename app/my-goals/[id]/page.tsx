import Link from "next/link";
import GoalWorkflowEditor from "@/components/goal-navigator/GoalWorkflowEditor";
import { getServerSession } from "@/lib/goalNavigatorStore";
import { getGoalEditor } from "@/lib/goalWorkflowService";
import { getNavigatorRecordDetail } from "@/lib/goalNavigatorActions";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export default async function MyGoalDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const result = await getNavigatorRecordDetail(id);

  if (!result.ok || !result.isOwner) {
    return (
      <div className="min-h-screen bg-gray-50">
        <main className="mx-auto max-w-3xl px-4 py-10">
          <div className="rounded-2xl border bg-white p-10 text-center shadow-sm">
            <p className="text-sm font-medium text-gray-500">{result.ok ? "この目標設定を編集する権限がありません" : result.message}</p>
            <Link
              href="/my-goals"
              className="mt-4 inline-flex rounded-xl border border-gray-200 px-4 py-2 text-sm font-bold text-gray-700 transition hover:bg-gray-50"
            >
              履歴一覧へ戻る
            </Link>
          </div>
        </main>
      </div>
    );
  }

  const { record } = result;
  const qualitative = record.kind === "qualitative";
  const session = await getServerSession();
  const loaded = session?.id && await getGoalEditor(record.kind, session, id, null);
  return (
    <main className="mx-auto max-w-5xl space-y-4 px-4 py-6">
      <Link href={qualitative ? "/qualitative-goal-navigator" : "/goal-navigator"} className="text-sm font-bold text-emerald-800">← {qualitative ? "定性" : "定量"}目標設定ナビゲーター</Link>
      <h1 className="text-lg font-bold text-gray-800">{record.title}</h1>
      {loaded && loaded.ok ? <GoalWorkflowEditor initialView={loaded.view} /> : <p>シートを読み込めませんでした。</p>}
    </main>
  );
}
