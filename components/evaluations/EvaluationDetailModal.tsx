"use client";

import { useState } from "react";
import type { EvaluationRecord, MonthlyTargetResult } from "@/lib/evaluationStore";
import { computeEvaluation } from "@/lib/evaluationEngine";
import { saveEvaluationRecordAction } from "@/lib/evaluationActions";
import { nextEvaluationApprovalStatus, type EvaluationAccessRole } from "@/lib/evaluationApproval";
import { QUALITATIVE_ITEM_LABELS } from "@/lib/evaluationConfig";

type MonthlyKind = "companyMonthly" | "personalMonthly" | "teamMonthly";

function numberValue(entry: MonthlyTargetResult | undefined, field: "target" | "result") {
  return entry?.[field] ?? "";
}

function formatHistoryDate(value: string) {
  return new Intl.DateTimeFormat("ja-JP", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Tokyo" }).format(new Date(value));
}

export default function EvaluationDetailModal({
  record,
  months,
  rankOptions,
  currentRole,
  onClose,
  onSaved,
  onFinalize,
  onShare,
  onReopen,
  pending,
}: {
  record: EvaluationRecord;
  months: string[];
  rankOptions: { value: string; label: string }[];
  currentRole: EvaluationAccessRole | null;
  onClose: () => void;
  onSaved: (record: EvaluationRecord) => void;
  onFinalize: (record: EvaluationRecord) => void;
  onShare: (record: EvaluationRecord) => void;
  onReopen: (record: EvaluationRecord) => void;
  pending: boolean;
}) {
  const [draft, setDraft] = useState<EvaluationRecord>(record);
  const [message, setMessage] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const confirmed = draft.status === "confirmed";

  const computed = computeEvaluation(draft, months);
  const canEdit = currentRole === "primary" || currentRole === "final";
  const readOnly = confirmed || !canEdit;
  const canApprove = canEdit && nextEvaluationApprovalStatus(draft.status, currentRole) !== null;

  function updateMonthly(kind: MonthlyKind, month: string, field: "target" | "result", value: string) {
    const num = value === "" ? 0 : Number(value);
    setDraft((current) => {
      const entries = { ...(current.quantitative[kind] || {}) };
      const legacyKind = computed.weight.otherType === "personal" ? "personalMonthly" : "teamMonthly";
      const prev = entries[month] ?? (kind === legacyKind ? current.quantitative.otherMonthly?.[month] : undefined) ?? { target: 0, result: 0 };
      entries[month] = { ...prev, [field]: num };
      return { ...current, quantitative: { ...current.quantitative, [kind]: entries } };
    });
  }

  function updateScore(itemIndex: number, month: string, value: string) {
    const num = Number(value);
    if (value !== "" && num !== 0 && num !== 10) return;
    setDraft((current) => ({
      ...current,
      qualitative: current.qualitative.map((item, index) => {
        if (index !== itemIndex) return item;
        const monthlyScores = { ...item.monthlyScores };
        if (value === "") delete monthlyScores[month];
        else monthlyScores[month] = num;
        return { ...item, monthlyScores };
      }),
    }));
  }

  function addItem() {
    if (readOnly || draft.qualitative.length >= 5) return;
    setDraft((current) => ({
      ...current,
      qualitative: [
        ...current.qualitative,
        {
          label: QUALITATIVE_ITEM_LABELS[current.qualitative.length] || `定性項目${current.qualitative.length + 1}`,
          monthlyScores: {},
        },
      ],
    }));
  }

  function removeItem(index: number) {
    if (readOnly || draft.qualitative.length <= 1) return;
    setDraft((current) => ({ ...current, qualitative: current.qualitative.filter((_, i) => i !== index) }));
  }

  async function handleSave() {
    if (readOnly) return;
    setSaving(true);
    setMessage(null);
    try {
      const res = await saveEvaluationRecordAction(draft);
      if (!res.ok) {
        setMessage(res.message);
        return;
      }
      onSaved(res.record);
      setMessage("保存しました");
    } finally {
      setSaving(false);
    }
  }

  const inputClass = "w-20 border border-gray-300 rounded-md px-2 py-1 text-right text-sm disabled:bg-gray-50";

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/50 p-4 sm:p-8">
      <div className="bg-white rounded-2xl shadow-xl w-full max-w-6xl">
        <div className="flex items-center justify-between px-6 py-4 border-b border-gray-200">
          <div>
            <h2 className="text-lg font-black text-gray-800">
              {draft.employeeName} <span className="text-sm font-bold text-gray-400">さんの評価</span>
            </h2>
            <p className="text-xs text-gray-500 mt-0.5">
              {draft.teamLabel} / グレード {draft.stageGrade} / 現ランク{" "}
              <span className="font-black text-slate-700">{draft.currentRank || "B"}</span> → 算出後{" "}
              <span className="font-black text-violet-700">{computed.rank.rank}</span> / 号俸 {draft.currentGokyu} →{" "}
              <span className="font-bold text-slate-700">{computed.newGokyu}</span>
              {readOnly ? (
                <span className={`ml-2 text-[10px] font-bold px-2 py-0.5 rounded-full border ${confirmed ? "bg-emerald-100 text-emerald-700 border-emerald-200" : "bg-sky-100 text-sky-700 border-sky-200"}`}>{confirmed ? "確定済み" : "閲覧専用"}</span>
              ) : null}
            </p>
          </div>
          <button onClick={onClose} className="text-gray-400 hover:text-gray-700 text-2xl leading-none" aria-label="閉じる">×</button>
        </div>

        <div className="px-6 py-5 space-y-6">
          {message ? <div className="bg-emerald-50 border border-emerald-200 text-emerald-700 text-sm rounded-lg px-4 py-3">{message}</div> : null}

          <section className="space-y-3">
            <h3 className="text-sm font-black text-gray-800 border-l-4 border-slate-400 pl-2">現状のランク・号俸・基本給（スタッフごとに修正可）</h3>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <label className="text-xs text-gray-500">現状ランク（マスター管理で編集可）
                <select disabled={readOnly} value={draft.currentRank || rankOptions[0]?.value || "B"} onChange={(event) => setDraft((current) => ({ ...current, currentRank: event.target.value }))} className="mt-1 w-full border border-gray-300 rounded-lg px-3 py-2 text-sm bg-white disabled:bg-gray-50">
                  {rankOptions.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
                  {rankOptions.every((option) => option.value !== (draft.currentRank || "")) && draft.currentRank ? <option value={draft.currentRank}>{draft.currentRank}（現在値）</option> : null}
                </select>
              </label>
              <label className="text-xs text-gray-500">現状号俸
                <input type="number" disabled={readOnly} value={draft.currentGokyu ?? ""} onChange={(event) => setDraft((current) => ({ ...current, currentGokyu: Number(event.target.value) || 0 }))} className="mt-1 w-full border border-gray-300 rounded-lg px-3 py-2 text-sm disabled:bg-gray-50" />
              </label>
              <label className="text-xs text-gray-500">①現状基本給
                <input type="number" disabled={readOnly} value={draft.currentSalary ?? ""} onChange={(event) => setDraft((current) => ({ ...current, currentSalary: Number(event.target.value) || 0 }))} className="mt-1 w-full border border-gray-300 rounded-lg px-3 py-2 text-sm disabled:bg-gray-50" />
              </label>
              <div className="text-xs text-gray-500">ステージ
                <p className="mt-2 text-sm font-bold text-gray-800">{computed.stage === "staff" ? "スタッフ" : computed.stage === "leader" ? "リーダー" : "マネージャー"}</p>
              </div>
            </div>
          </section>

          <section className="space-y-3">
            <div className="flex items-center justify-between flex-wrap gap-2">
              <h3 className="text-sm font-black text-gray-800 border-l-4 border-sky-500 pl-2">定量評価（月別入力・達成率は100%で頭打ち）</h3>
              {draft.quantitative.sourceRecordIds.length > 0 ? <span className="text-[10px] font-bold px-2 py-1 rounded-full bg-sky-100 text-sky-700 border border-sky-200">定量目標シートから月別自動取込済み（{draft.quantitative.sourceRecordIds.length}件）</span> : null}
            </div>
            <div className="overflow-x-auto border border-gray-200 rounded-xl">
              <table className="w-full text-sm">
                <thead>
                  <tr className="bg-sky-50 text-xs text-gray-500 border-b border-gray-200">
                    <th className="px-3 py-2 text-left font-bold" rowSpan={2}>月</th>
                    <th className="px-3 py-1.5 font-bold border-l border-gray-200" colSpan={3}>全社目標（{Math.round(computed.weight.company * 100)}%）</th>
                    <th className="px-3 py-1.5 font-bold border-l border-gray-200" colSpan={3}>個人目標</th>
                    <th className="px-3 py-1.5 font-bold border-l border-gray-200" colSpan={3}>チーム目標</th>
                  </tr>
                  <tr className="bg-sky-50 text-[10px] text-gray-400 border-b border-gray-200">
                    {[0, 1, 2].map((group) => (
                      <FragmentGoalHeaders key={group} />
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {months.map((month, index) => {
                    const company = draft.quantitative.companyMonthly?.[month];
                    const personal = draft.quantitative.personalMonthly?.[month] ?? (computed.weight.otherType === "personal" ? draft.quantitative.otherMonthly?.[month] : undefined);
                    const team = draft.quantitative.teamMonthly?.[month] ?? (computed.weight.otherType === "team" ? draft.quantitative.otherMonthly?.[month] : undefined);
                    const entries = [
                      { kind: "companyMonthly" as const, entry: company, rate: computed.monthlyCompanyRates[index] },
                      { kind: "personalMonthly" as const, entry: personal, rate: computed.monthlyPersonalRates[index] },
                      { kind: "teamMonthly" as const, entry: team, rate: computed.monthlyTeamRates[index] },
                    ];
                    return (
                      <tr key={month} className="border-b border-gray-100">
                        <td className="px-3 py-2 font-bold text-gray-700 whitespace-nowrap">{month.slice(0, 4)}年{month.slice(5)}月</td>
                        {entries.map(({ kind, entry, rate }) => (
                          <QuantitativeCells key={kind} kind={kind} month={month} entry={entry} rate={rate} readOnly={readOnly} inputClass={inputClass} onChange={updateMonthly} />
                        ))}
                      </tr>
                    );
                  })}
                  <tr className="bg-slate-50 font-bold border-t-2 border-gray-200">
                    <td className="px-3 py-2 text-gray-800">{months.length === 4 ? "クール合計" : "四半期合計（旧期間）"}</td>
                    {[
                      { sum: computed.companySum, rate: computed.companyRate },
                      { sum: computed.personalSum, rate: computed.personalRate },
                      { sum: computed.teamSum, rate: computed.teamRate },
                    ].map(({ sum, rate }, index) => (
                      <SummaryCells key={index} sum={sum} rate={rate} />
                    ))}
                  </tr>
                </tbody>
              </table>
            </div>
            <p className="text-xs text-gray-600">
              全社 {computed.companyPoints}pt + 個人 {computed.personalPoints}pt + チーム {computed.teamPoints}pt = 定量ポイント <span className="font-bold">{computed.quantPoints}</span><br />
              個人・チームは既存の個人/チーム配点（{Math.round(computed.weight.other * 100)}%）を共有し、両方に達成率がある場合は50%ずつ、片方のみの場合はその項目に全配分します。目標値0の達成率は「—」、ポイントは0です。
            </p>
          </section>

          <section className="space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-black text-gray-800 border-l-4 border-violet-500 pl-2">定性評価（月別 0 / 10 の二択・項目あたり満点 {months.length * 10}）</h3>
              {!readOnly ? <button onClick={addItem} disabled={draft.qualitative.length >= 5} className="text-xs font-bold px-3 py-1.5 rounded-lg border border-violet-200 text-violet-700 bg-violet-50 hover:bg-violet-100 disabled:opacity-40">項目を追加</button> : null}
            </div>
            <div className="overflow-x-auto border border-gray-200 rounded-xl">
              <table className="w-full text-sm">
                <thead><tr className="bg-violet-50 text-xs text-gray-500 border-b border-gray-200"><th className="px-3 py-2 text-left font-bold">項目</th>{months.map((month) => <th key={month} className="px-3 py-2 font-bold">{month.slice(5)}月</th>)}<th className="px-3 py-2 font-bold">合計</th><th className="px-3 py-2" /></tr></thead>
                <tbody>
                  {draft.qualitative.map((item, itemIndex) => (
                    <tr key={itemIndex} className="border-b border-gray-100">
                      <td className="px-3 py-2 text-gray-700 font-medium">{item.label}</td>
                      {months.map((month) => {
                        const score = item.monthlyScores[month];
                        return (
                          <td key={month} className="px-2 py-1.5">
                            <select disabled={readOnly} value={score ?? ""} onChange={(event) => updateScore(itemIndex, month, event.target.value)} aria-label={`${item.label} ${month.slice(5)}月`} className="w-20 border border-gray-300 rounded-md px-2 py-1 text-center text-sm bg-white disabled:bg-gray-50">
                              <option value="">未入力</option>
                              <option value="0">0</option>
                              <option value="10">10</option>
                              {score !== undefined && score !== 0 && score !== 10 ? <option value={score}>{score}（旧データ）</option> : null}
                            </select>
                          </td>
                        );
                      })}
                      <td className="px-3 py-2 text-center font-mono font-bold text-gray-800">{computed.qualItemScores[itemIndex] ?? 0} / {computed.qualItemMax}</td>
                      <td className="px-3 py-2 text-center">{!readOnly && draft.qualitative.length > 1 ? <button onClick={() => removeItem(itemIndex)} className="text-xs text-rose-500 hover:text-rose-700 font-bold">削除</button> : null}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="text-xs text-gray-600">定性達成率 <span className="font-bold">{computed.qualRate ?? "—"}</span>%（{computed.qualScore} / {computed.qualMax} 点）→ 定性ポイント <span className="font-bold">{computed.qualPoints}</span> / 120。旧データの0・10以外の点数は変更するまで保持し、算出にもその値を使用します。</p>
          </section>

          {(draft.status !== "draft" || draft.finalComment) ? (
            <section className="space-y-3">
              <h3 className="text-sm font-black text-gray-800 border-l-4 border-emerald-500 pl-2">最終コメント（本人に共有）</h3>
              <textarea value={draft.finalComment ?? ""} readOnly={draft.status !== "primary_approved" || currentRole !== "final"} maxLength={4000} onChange={(event) => setDraft((current) => ({ ...current, finalComment: event.target.value }))} placeholder="最終承認時に本人へ共有するコメントを入力" className="w-full min-h-24 border border-gray-300 rounded-xl px-3 py-2 text-sm read-only:bg-gray-50" />
            </section>
          ) : null}

          <section className="space-y-3">
            <h3 className="text-sm font-black text-gray-800 border-l-4 border-amber-500 pl-2">算出結果と基本給</h3>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <ResultCard label="総合点" value={String(computed.totalScore)} />
              <div className="border border-gray-200 rounded-xl p-3 text-center"><p className="text-[10px] font-bold text-gray-400">獲得ランク</p><p className="text-xl font-black text-violet-700">{computed.rank.rank}</p><p className="text-[10px] text-gray-400">号俸 {computed.rank.gokyuPoints > 0 ? "+" : ""}{computed.rank.gokyuPoints}</p></div>
              <div className="border border-gray-200 rounded-xl p-3 text-center"><p className="text-[10px] font-bold text-gray-400">②評価結果基本給</p><p className="text-lg font-black text-gray-800">{computed.resultSalary.toLocaleString()}</p><p className="text-[10px] text-gray-400">号俸 {draft.currentGokyu} → {computed.newGokyu}</p></div>
              <div className="border border-amber-300 bg-amber-50 rounded-xl p-3 text-center"><p className="text-[10px] font-bold text-amber-600">③確定基本給</p><p className="text-lg font-black text-amber-700">{computed.finalSalary.toLocaleString()}</p><p className="text-[10px] text-amber-600">③−① {computed.diffFromCurrent > 0 ? "+" : ""}{computed.diffFromCurrent.toLocaleString()}</p></div>
            </div>
            <div className="flex items-end gap-3 flex-wrap">
              <label className="text-xs text-gray-500">手動調整額（③ − ②）<input type="number" disabled={readOnly} value={draft.adjustment ?? ""} onChange={(event) => setDraft((current) => ({ ...current, adjustment: Number(event.target.value) || 0 }))} className="mt-1 block w-40 border border-gray-300 rounded-lg px-3 py-2 text-sm disabled:bg-gray-50" /></label>
              <p className="text-xs text-gray-400 flex-1">①現状基本給 {draft.currentSalary.toLocaleString()} → ② {computed.resultSalary.toLocaleString()} → ③ {computed.finalSalary.toLocaleString()}</p>
            </div>
          </section>

          <section className="space-y-3">
            <h3 className="text-sm font-black text-gray-800 border-l-4 border-slate-500 pl-2">承認・共有履歴</h3>
            <ul className="rounded-xl border border-gray-200 bg-gray-50 px-4 py-3 text-xs text-gray-600 space-y-2">
              <li>評価レコード作成: {formatHistoryDate(draft.createdAt)}</li>
              {draft.primaryApprovedAt ? <li>一次承認: {formatHistoryDate(draft.primaryApprovedAt)} / {draft.primaryApprovedBy || "承認者未記録"}</li> : null}
              {draft.returnedAt ? <li>差し戻し: {formatHistoryDate(draft.returnedAt)} / {draft.returnedBy || "操作者未記録"}</li> : null}
              {draft.confirmedAt ? <li>最終承認: {formatHistoryDate(draft.confirmedAt)} / {draft.confirmedBy || "承認者未記録"}</li> : null}
              {draft.sharedAt ? <li>本人共有: {formatHistoryDate(draft.sharedAt)} / {draft.sharedBy || "操作者未記録"}</li> : null}
              <li>最終更新: {formatHistoryDate(draft.updatedAt)}</li>
            </ul>
          </section>
        </div>

        <div className="flex items-center justify-end gap-3 px-6 py-4 border-t border-gray-200 bg-gray-50 rounded-b-2xl">
          <button onClick={onClose} className="text-sm font-bold px-4 py-2 rounded-lg border border-gray-300 text-gray-600 hover:bg-gray-100">閉じる</button>
          {!canEdit ? <span className="text-xs font-bold text-sky-700">開発者（閲覧のみ）のため、変更・承認・共有はできません</span> : confirmed ? (
            <>
              <span className={`text-xs font-bold px-3 py-2 rounded-lg ${draft.sharedAt ? "bg-emerald-100 text-emerald-700" : "bg-gray-100 text-gray-500"}`}>{draft.sharedAt ? "本人に共有済み" : "本人未共有"}</span>
              {currentRole === "final" ? (
                <>
                  {!draft.sharedAt ? <button onClick={() => onShare(draft)} disabled={pending} className="text-sm font-bold px-4 py-2 rounded-lg bg-emerald-600 text-white hover:bg-emerald-700 disabled:opacity-50">本人に共有</button> : null}
                  <button onClick={() => onReopen(draft)} disabled={pending} className="text-sm font-bold px-4 py-2 rounded-lg bg-slate-600 text-white hover:bg-slate-700 disabled:opacity-50">再編集（確定取消）</button>
                </>
              ) : <span className="text-xs text-gray-500">最終承認済み</span>}
            </>
          ) : (
            <>
              <button onClick={handleSave} disabled={saving || pending} className="text-sm font-bold px-4 py-2 rounded-lg border border-slate-300 text-slate-700 hover:bg-slate-100 disabled:opacity-50">{saving ? "保存中..." : "保存"}</button>
              {canApprove ? <button onClick={() => onFinalize(draft)} disabled={saving || pending} className="text-sm font-bold px-5 py-2 rounded-lg bg-emerald-600 text-white hover:bg-emerald-700 disabled:opacity-50">{draft.status === "draft" ? "一次承認する" : "最終承認する"}</button> : <span className="text-xs text-gray-500">{draft.status === "draft" ? "一次承認者のみ承認できます" : "最終承認者のみ承認できます"}</span>}
            </>
          )}
        </div>
      </div>
    </div>
  );
}

function FragmentGoalHeaders() {
  return <><th className="px-2 py-1.5 font-bold border-l border-gray-200">目標値</th><th className="px-2 py-1.5 font-bold">結果値</th><th className="px-2 py-1.5 font-bold">達成率</th></>;
}

function QuantitativeCells({ kind, month, entry, rate, readOnly, inputClass, onChange }: {
  kind: MonthlyKind;
  month: string;
  entry: MonthlyTargetResult | undefined;
  rate: number | null;
  readOnly: boolean;
  inputClass: string;
  onChange: (kind: MonthlyKind, month: string, field: "target" | "result", value: string) => void;
}) {
  return <><td className="px-2 py-1.5 border-l border-gray-200"><input type="number" min={0} disabled={readOnly} value={numberValue(entry, "target")} onChange={(event) => onChange(kind, month, "target", event.target.value)} aria-label={`${kind} ${month} 目標値`} className={inputClass} /></td><td className="px-2 py-1.5"><input type="number" min={0} disabled={readOnly} value={numberValue(entry, "result")} onChange={(event) => onChange(kind, month, "result", event.target.value)} aria-label={`${kind} ${month} 結果値`} className={inputClass} /></td><td className="px-2 py-1.5 text-center font-mono font-bold text-gray-800">{rate !== null ? `${rate}%` : "—"}</td></>;
}

function SummaryCells({ sum, rate }: { sum: { target: number; result: number }; rate: number | null }) {
  return <><td className="px-2 py-2 text-right font-mono border-l border-gray-200">{sum.target.toLocaleString()}</td><td className="px-2 py-2 text-right font-mono">{sum.result.toLocaleString()}</td><td className="px-2 py-2 text-center font-mono">{rate !== null ? `${rate}%` : "—"}</td></>;
}

function ResultCard({ label, value }: { label: string; value: string }) {
  return <div className="border border-gray-200 rounded-xl p-3 text-center"><p className="text-[10px] font-bold text-gray-400">{label}</p><p className="text-xl font-black text-gray-800">{value}</p></div>;
}
