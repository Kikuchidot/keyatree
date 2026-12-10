"use client";

import { useState, useTransition } from "react";
import { reviewLegacyNavigatorAction } from "@/lib/goalNavigatorActions";

const button = "min-h-9 rounded-lg border px-2.5 py-1 text-xs font-bold disabled:opacity-50";

export default function LegacyGoalReview({ recordId, revision, className, onReviewed }: {
  recordId: string;
  revision: string;
  className?: string;
  onReviewed?: () => void;
}) {
  const [returning, setReturning] = useState(false);
  const [reason, setReason] = useState("");
  const [error, setError] = useState("");
  const [done, setDone] = useState("");
  const [pending, startTransition] = useTransition();

  function review(decision: "approve" | "reject") {
    setError("");
    startTransition(async () => {
      try {
        const result = await reviewLegacyNavigatorAction(recordId, revision, decision, decision === "reject" ? reason : "");
        if (!result.ok) { setError(result.message); return; }
        setDone(decision === "approve" ? "承認しました。" : "差戻ししました。");
        onReviewed?.();
      } catch {
        setError("処理できませんでした。再読み込みして状態を確認してください。");
      }
    });
  }

  if (done) return <p role="status" className="mt-2 text-xs font-bold text-emerald-700">{done}</p>;

  return (
    <div className={`mt-2 max-w-xs space-y-1.5 ${className ?? ""}`} aria-busy={pending}>
      <div className="flex flex-wrap gap-1.5">
        <button type="button" disabled={pending || returning} className={`${button} border-emerald-700 bg-emerald-700 text-white`}
          onClick={() => { if (window.confirm("この旧形式シートを承認しますか？")) review("approve"); }}>承認</button>
        <button type="button" disabled={pending} aria-expanded={returning} className={`${button} border-rose-200 bg-white text-rose-700`}
          onClick={() => { setReturning(!returning); setError(""); }}>{returning ? "キャンセル" : "差戻し"}</button>
      </div>
      {returning && <form className="space-y-1.5" onSubmit={(event) => { event.preventDefault(); review("reject"); }}>
        <label className="block text-xs text-gray-700">
          差戻し理由（必須）
          <textarea value={reason} onChange={(event) => setReason(event.target.value)} required maxLength={2000} disabled={pending}
            className="mt-1 block w-full rounded-lg border border-gray-300 bg-white p-2 text-sm" />
        </label>
        <button type="submit" disabled={pending || !reason.trim()} className={`${button} border-rose-700 bg-rose-700 text-white`}>差戻しを実行</button>
      </form>}
      {error && <p role="alert" className="break-words text-xs text-rose-700">{error}</p>}
    </div>
  );
}
