"use client";

import { useEffect, useState } from "react";
import type { MvgRemovalRequest, MvgSentVote } from "@/lib/mvgStore";

const sentEndpoint = "/api/mvg/sent";
const adminEndpoint = "/api/mvg/removal-requests";
const statusText = {
  active: "送信済み",
  pending: "承認待ち",
  approved: "承認済み・削除済み",
  rejected: "非承認・投票は維持",
  removed: "削除済み",
};
const dateTime = new Intl.DateTimeFormat("ja-JP", { timeZone: "Asia/Tokyo", dateStyle: "medium", timeStyle: "short" });
const buttonStyle = "max-[768px]:min-h-11 whitespace-nowrap rounded-lg border px-3 py-2 text-sm font-bold hover:bg-gray-50 disabled:opacity-50";
const cardStyle = "space-y-3 rounded-xl border bg-gray-50 p-4";

function displayTime(value: string) {
  return Number.isFinite(Date.parse(value)) ? dateTime.format(new Date(value)) : "時刻不明";
}

function useMvgRows<T>(endpoint: string, field: string, version: number, enabled = true) {
  const [rows, setRows] = useState<T[] | "error" | null>(null);
  const [revision, setRevision] = useState(0);
  useEffect(() => {
    if (!enabled) return;
    const controller = new AbortController();
    fetch(endpoint, { cache: "no-store", signal: controller.signal })
      .then(async (response) => {
        if (!response.ok) throw new Error("MVG rows unavailable");
        const body = await response.json();
        if (!controller.signal.aborted) setRows(body[field]);
      })
      .catch(() => { if (!controller.signal.aborted) setRows("error"); });
    return () => controller.abort();
  }, [endpoint, field, revision, version, enabled]);
  return { rows, reload: () => setRevision((value) => value + 1) };
}

async function submit(endpoint: string, body: Record<string, string>) {
  const response = await fetch(endpoint, {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(result.message || "操作を完了できませんでした。");
}

function SectionStatus({ rows, empty }: { rows: unknown[] | "error" | null; empty: string }) {
  if (rows === null) return <p role="status" className="text-sm text-gray-500">読み込み中…</p>;
  if (rows === "error") return <p role="alert" className="text-sm text-red-700">取得できませんでした。「更新」からもう一度お試しください。</p>;
  return rows.length === 0 ? <p className="text-sm text-gray-500">{empty}</p> : null;
}

export function MvgSentHistory({ version }: { version: number }) {
  const [expanded, setExpanded] = useState(false);
  const { rows, reload } = useMvgRows<MvgSentVote>(sentEndpoint, "votes", version, expanded);
  const [selected, setSelected] = useState<string | null>(null);
  const [reason, setReason] = useState("");
  const [pending, setPending] = useState(false);
  const [feedback, setFeedback] = useState("");

  async function change(vote: MvgSentVote, mode: "remove" | "request") {
    setPending(true);
    setFeedback("");
    try {
      await submit(sentEndpoint, { voteId: vote.id, mode, ...(mode === "request" ? { reason } : {}) });
      setFeedback(mode === "remove" ? "投票を削除しました。" : "削除を申請しました。審査結果はこの履歴に表示されます。");
      setSelected(null);
      setReason("");
    } catch (error) {
      setFeedback(error instanceof Error ? error.message : "操作を完了できませんでした。");
    } finally {
      reload();
      setPending(false);
    }
  }

  return (
    <section aria-labelledby="mvg-sent-heading" className="space-y-4 rounded-2xl border bg-white p-5 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="mvg-sent-heading" className="font-bold text-gray-800">MVG送信履歴</h2>
        <button type="button" className={buttonStyle} aria-expanded={expanded} aria-controls="mvg-sent-body" onClick={() => setExpanded(!expanded)}>
          {expanded ? "履歴を閉じる" : "履歴を見る"}
        </button>
      </div>
      <p className="text-sm text-gray-600">自分の直近3件のうち、送信から24時間以内は即削除できます。それ以外は削除申請が必要です。送信済みの通知メールは取り消せません。</p>
      {expanded && <div id="mvg-sent-body" className="space-y-3">
        <button type="button" onClick={reload} className={buttonStyle}>更新</button>
        <SectionStatus rows={rows} empty="送信済みの投票はありません。" />
        {feedback && <p role="status" className="text-sm font-bold text-gray-700">{feedback}</p>}
        {Array.isArray(rows) && <ul className="space-y-3">
          {rows.map((vote) => <li key={vote.id} className={cardStyle}>
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <p className="font-bold [overflow-wrap:anywhere]">{vote.toEmployeeName} さんへ</p>
              <span className="whitespace-nowrap rounded-full bg-white px-2 py-1 text-xs font-bold">{statusText[vote.status]}</span>
            </div>
            <p className="text-xs text-gray-600">{vote.period}年度 ・ {vote.submittedAt ? displayTime(vote.submittedAt) : vote.votedAt}</p>
            <p className="whitespace-pre-wrap [overflow-wrap:anywhere] text-sm">{vote.message}</p>
            {vote.status === "active" && (selected === vote.id && !vote.canRemoveNow ? (
              <form className="space-y-2" onSubmit={(event) => { event.preventDefault(); void change(vote, "request"); }}>
                <label className="block text-sm font-semibold">削除理由（任意）
                  <textarea value={reason} onChange={(event) => setReason(event.target.value)} maxLength={500} rows={2} className="mt-1 block w-full rounded-lg border bg-white px-3 py-2 font-normal" />
                </label>
                <div className="flex flex-wrap gap-2">
                  <button type="submit" disabled={pending} className={buttonStyle}>申請する</button>
                  <button type="button" disabled={pending} className={buttonStyle} onClick={() => setSelected(null)}>キャンセル</button>
                </div>
              </form>
            ) : <button type="button" disabled={pending} className={buttonStyle} onClick={() => {
              if (!vote.canRemoveNow) { setSelected(vote.id); setReason(""); }
              else if (window.confirm("この投票を削除しますか？送信済みメールは取り消せません。")) void change(vote, "remove");
            }}>{vote.canRemoveNow ? "今すぐ削除" : "削除申請"}</button>)}
          </li>)}
        </ul>}
      </div>}
    </section>
  );
}

export function MvgRemovalRequests({ version, onReviewed }: { version: number; onReviewed: () => void }) {
  const { rows, reload } = useMvgRows<MvgRemovalRequest>(adminEndpoint, "requests", version);
  const [pending, setPending] = useState(false);
  const [feedback, setFeedback] = useState("");

  async function review(voteId: string, mode: "approve" | "reject") {
    if (!window.confirm(mode === "approve" ? "申請を承認し、この投票を削除しますか？" : "申請を非承認にして、投票を維持しますか？")) return;
    setPending(true);
    setFeedback("");
    try {
      await submit(adminEndpoint, { voteId, mode });
      setFeedback(mode === "approve" ? "申請を承認し、投票を削除しました。" : "申請を非承認にしました。投票は変更していません。");
      onReviewed();
    } catch (error) {
      setFeedback(error instanceof Error ? error.message : "審査結果を保存できませんでした。");
    } finally {
      reload();
      setPending(false);
    }
  }

  return (
    <section aria-labelledby="mvg-removal-heading" className="space-y-4 rounded-2xl border bg-white p-5 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="mvg-removal-heading" className="font-bold text-gray-800">投票の削除申請</h2>
        <button type="button" className={buttonStyle} onClick={reload}>更新</button>
      </div>
      <p className="text-sm text-gray-600">すべての年度の申請を表示しています。承認するまで集計や投票の表示は変わりません。</p>
      <SectionStatus rows={rows} empty="削除申請はありません。" />
      {feedback && <p role="status" className="text-sm font-bold text-gray-700">{feedback}</p>}
      {Array.isArray(rows) && <ul className="space-y-3">
        {rows.map((row) => <li key={row.voteId} className={cardStyle}>
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <p className="font-bold [overflow-wrap:anywhere]">申請者：{row.applicant}</p>
            <span className="whitespace-nowrap rounded-full bg-white px-2 py-1 text-xs font-bold">{statusText[row.status]}</span>
          </div>
          <p className="text-xs text-gray-600">申請：{displayTime(row.requestedAt)}{row.resolvedAt ? ` ・ 審査：${displayTime(row.resolvedAt)}` : ""}</p>
          <p className="text-sm font-semibold [overflow-wrap:anywhere]">
            対象投票：{row.recipient} さんへ <span className="inline-block whitespace-nowrap">（{row.votedAt}）</span>
          </p>
          <p className="whitespace-pre-wrap [overflow-wrap:anywhere] text-sm">{row.message}</p>
          <p className="whitespace-pre-wrap [overflow-wrap:anywhere] text-sm text-gray-600">理由：{row.reason || "記入なし"}</p>
          {row.status === "pending" && <div className="flex flex-wrap gap-2">
            <button type="button" disabled={pending} className={`${buttonStyle} border-emerald-200 text-emerald-800`} onClick={() => void review(row.voteId, "approve")}>承認して削除</button>
            <button type="button" disabled={pending} className={buttonStyle} onClick={() => void review(row.voteId, "reject")}>非承認</button>
          </div>}
        </li>)}
      </ul>}
    </section>
  );
}
