"use client";

import { useEffect, useRef, useState } from "react";
import type { MvgVote } from "@/lib/mvgStore";

type ReceivedVote = Pick<MvgVote, "id" | "fromEmployeeName" | "message" | "votedAt">;
const dateFormatter = new Intl.DateTimeFormat("ja-JP", { timeZone: "Asia/Tokyo", dateStyle: "medium" });

function useReceivedVotes(employeeId: string, view: "recent" | "all") {
  const [result, setResult] = useState<ReceivedVote[] | "error" | null>(null);
  useEffect(() => {
    const controller = new AbortController();
    const params = new URLSearchParams({ employeeId, view });
    fetch(`/api/mvg/received?${params}`, { signal: controller.signal, cache: "no-store" })
      .then((response) => {
        if (!response.ok) throw new Error("Votes unavailable");
        return response.json() as Promise<{ votes: ReceivedVote[] }>;
      })
      .then(({ votes }) => { if (!controller.signal.aborted) setResult(votes); })
      .catch(() => { if (!controller.signal.aborted) setResult("error"); });
    return () => controller.abort();
  }, [employeeId, view]);
  return result;
}

function VoteList({ votes }: { votes: ReturnType<typeof useReceivedVotes> }) {
  if (votes === null) return <p role="status" className="text-sm text-gray-500">読み込み中…</p>;
  if (votes === "error") return <p role="alert" className="text-sm text-red-700">取得できませんでした。時間をおいて再度お試しください。</p>;
  if (votes.length === 0) return <p className="rounded-xl bg-gray-50 p-4 text-sm text-gray-600">受け取ったMVG投票はまだありません。</p>;
  return (
    <ul className="space-y-3">
      {votes.map((vote) => (
        <li key={vote.id} className="rounded-xl border border-emerald-100 bg-emerald-50/40 p-4">
          <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
            <p className="text-sm font-bold break-words text-gray-900">{vote.fromEmployeeName || "投票者名なし"}</p>
            <time dateTime={vote.votedAt} className="text-xs text-gray-600">
              {Number.isFinite(Date.parse(vote.votedAt)) ? dateFormatter.format(new Date(vote.votedAt)) : "日付なし"}
            </time>
          </div>
          <p className="mt-2 whitespace-pre-wrap [overflow-wrap:anywhere] text-sm text-gray-800">{vote.message}</p>
        </li>
      ))}
    </ul>
  );
}

function AllVotes({ employeeId }: { employeeId: string }) {
  const votes = useReceivedVotes(employeeId, "all");
  return <VoteList votes={votes} />;
}

export default function EmployeeMvgHistory({ employeeId }: { employeeId: string }) {
  const votes = useReceivedVotes(employeeId, "recent");
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState(false);

  return (
    <section aria-labelledby="received-mvg-heading" className="space-y-4 rounded-2xl border bg-white p-5 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="received-mvg-heading" className="text-base font-bold text-gray-800">仲間からのありがとう</h2>
        {Array.isArray(votes) && votes.length > 0 && (
          <button type="button" onClick={() => { dialogRef.current?.showModal(); setOpen(true); }} className="rounded-lg border border-emerald-200 px-3 py-2 text-sm font-bold text-emerald-800 hover:bg-emerald-50">
            一覧を見る
          </button>
        )}
      </div>
      <VoteList votes={votes} />
      <dialog ref={dialogRef} onClose={() => setOpen(false)} aria-labelledby="all-mvg-heading" className="m-auto max-h-[85dvh] w-[calc(100%-2rem)] max-w-lg overflow-y-auto rounded-2xl border bg-white p-5 text-gray-900 shadow-xl backdrop:bg-black/40">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <h3 id="all-mvg-heading" className="font-bold">仲間からのありがとう 一覧</h3>
          <form method="dialog"><button type="submit" autoFocus className="rounded-lg border px-3 py-2 text-sm font-bold hover:bg-gray-50">閉じる</button></form>
        </div>
        {open && <AllVotes employeeId={employeeId} />}
      </dialog>
    </section>
  );
}
