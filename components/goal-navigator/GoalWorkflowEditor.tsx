"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import QualitativeFoundation from "@/components/goal-navigator/QualitativeFoundation";
import QualitativeSheet from "@/components/goal-navigator/QualitativeSheet";
import { editableQualitativeGoalFields, qualitativeCompetencyOptions, qualitativeGoalSections, qualitativeGoalValidation } from "@/lib/qualitativeGoalWorkflow";
import QuantitativeSheet from "@/components/goal-navigator/QuantitativeSheet";
import type { GoalEditorView } from "@/lib/goalWorkflowService";
import { editableGoalFields, getGoalWorkflow, goalDeadline, goalSections, goalStageLabels, goalStages, goalStatusLabel, goalSubmitLabels, goalValidation, todayJst, type GoalFieldError } from "@/lib/quantitativeGoalWorkflow";

const actionClass = "rounded-xl border border-emerald-200 px-4 py-2 text-sm font-bold text-emerald-700 disabled:opacity-50";

export default function GoalWorkflowEditor({ initialView }: { initialView: GoalEditorView }) {
  const [view, setView] = useState(initialView);
  const [answers, setAnswers] = useState(initialView.record?.answers ?? {});
  const [errors, setErrors] = useState<GoalFieldError[]>([]);
  const [message, setMessage] = useState("");
  const [pending, setPending] = useState(false);
  const [reporting, setReporting] = useState(false);
  const sheet = useRef<HTMLDivElement>(null);
  const summary = useRef<HTMLDivElement>(null);
  const { record, period, stage, canEdit, kind } = view;
  const qualitative = kind === "qualitative";
  const sections = qualitative ? qualitativeGoalSections : goalSections;
  const editableFields = qualitative ? editableQualitativeGoalFields(stage, record?.answers ?? {}) : editableGoalFields(stage);

  function showErrors(next: GoalFieldError[]) {
    setErrors(next);
    requestAnimationFrame(() => summary.current?.focus());
  }

  async function save(operation: "draft" | "advance") {
    if (!canEdit || !stage || pending) return;
    setMessage("");
    if (operation === "advance") {
      const invalid = qualitative ? qualitativeGoalValidation(stage, answers) : goalValidation(stage, answers);
      if (invalid.length) return showErrors(invalid);
    }
    setPending(true);
    try {
      const patch = Object.fromEntries(editableFields.filter(({ key }) => answers[key] !== (record?.answers[key])).map(({ key }) => [key, answers[key] ?? ""]));
      const response = await fetch(`/api/goal-navigators/${kind}`, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: record?.id ?? null, period, revision: record?.updatedAt ?? null, operation, answers: patch }),
      });
      const result = await response.json();
      if (!response.ok || !result.ok) {
        setMessage(result.message ?? "保存できませんでした。");
        if (result.errors?.length) showErrors(result.errors);
        return;
      }
      setView(result.view);
      setAnswers(result.view.record?.answers ?? {});
      setErrors([]);
      setMessage(operation === "draft" ? "下書きを保存しました。" : "次の段階に進みました。");
    } catch {
      setMessage("保存できませんでした。再読み込みしてからお試しください。");
    } finally {
      setPending(false);
    }
  }

  async function generateReport() {
    if (!sheet.current) return;
    setReporting(true);
    try {
      const [{ default: html2canvas }, { jsPDF }] = await Promise.all([import("html2canvas-pro"), import("jspdf")]);
      const element = sheet.current;
      if (!element) return;
      const canvas = await html2canvas(element, { scale: 2, backgroundColor: "#ffffff" });
      const pdf = new jsPDF({ unit: "mm", format: "a4" });
      const pageCanvas = document.createElement("canvas");
      pageCanvas.width = canvas.width;
      const pageHeight = Math.floor(canvas.width * 277 / 190);
      for (let offset = 0; offset < canvas.height; offset += pageHeight) {
        pageCanvas.height = Math.min(canvas.height - offset, pageHeight);
        pageCanvas.getContext("2d")?.drawImage(canvas, 0, offset, canvas.width, pageCanvas.height, 0, 0, canvas.width, pageCanvas.height);
        if (offset) pdf.addPage();
        pdf.addImage(pageCanvas, "PNG", 10, 10, 190, pageCanvas.height * 190 / canvas.width);
      }
      pdf.save(qualitative ? "qualitative-goal-navigator-report.pdf" : "goal-navigator-report.pdf");
    } catch {
      setMessage("レポートを生成できませんでした。");
    } finally {
      setReporting(false);
    }
  }

  const currentIndex = stage === "complete" ? goalStages.length : stage ? goalStages.indexOf(stage) : -1;
  const today = todayJst();
  const invalid = new Map(errors.map(({ key, message }) => [key, message]));
  const savedAt = record && getGoalWorkflow(record)?.draftSavedAt;

  return (
    <div className="space-y-4">
      <div className="rounded-2xl border bg-white p-4 shadow-sm">
        <p className="text-sm font-bold text-emerald-800" role="status">{record ? goalStatusLabel(record) : "目標設定 · 未保存"}{savedAt ? `（${new Date(savedAt).toLocaleString("ja-JP", { timeZone: "Asia/Tokyo", hour12: false })} JST）` : ""}</p>
        {view.missingAssignee && <p className="mt-2 rounded-lg bg-amber-50 p-3 text-sm font-bold text-amber-900">承認者の割り当てが必要です。管理者に割り当てを依頼してください。</p>}
        {!stage && <p className="mt-2 text-sm text-gray-600">旧形式の履歴です。保存済みの内容を閲覧できます。</p>}
        {stage && !period && <p className="mt-2 text-sm text-gray-600">対象月が確認できない旧形式のため、閲覧のみ可能です。</p>}
      </div>
      {errors.length > 0 && (
        <div ref={summary} tabIndex={-1} role="alert" className="rounded-xl border border-red-500 bg-red-50 p-4 text-sm text-red-800">
          <p className="font-bold">未入力または形式が正しくない欄（{errors.length}件）</p>
          <ul className="mt-2 list-disc pl-5">{errors.map(({ key, message }) => <li key={key}><a href={`#goal-${key}`} className="underline">{message}</a></li>)}</ul>
        </div>
      )}
      <div ref={sheet} className="space-y-4 rounded-2xl border bg-white p-3 sm:p-5">
        <div>
          <h2 className="font-bold text-gray-900">{qualitative ? "定性" : "定量"}目標設定シート</h2>
          <p className="text-sm text-gray-600">{view.employeeName} {qualitative && view.department && `／${view.department}`} {period && `· 対象月 ${period}`}</p>
        </div>
        {record?.reviewComment && <p className="whitespace-pre-wrap rounded-lg bg-gray-50 p-3 text-sm text-gray-700">承認・差戻しコメント：{record.reviewComment}</p>}
        {!stage || !period ? (qualitative ? <QualitativeSheet answers={answers} onChange={() => {}} disabled profile={{ name: view.employeeName, department: view.department }} fieldEdits={record?.fieldEdits} /> : <QuantitativeSheet answers={answers} onChange={() => {}} disabled profile={{ name: view.employeeName }} fieldEdits={record?.fieldEdits} />) : goalStages.map((step, index) => {
          const deadline = goalDeadline(period, step);
          const editing = step === stage && canEdit;
          return (
            <section key={step} className={`space-y-4 rounded-xl border p-3 sm:p-4 ${step === stage ? "border-emerald-300 bg-emerald-50/40" : "border-gray-200"}`} aria-label={goalStageLabels[step]}>
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                <h3 className="font-bold text-gray-900">{goalStageLabels[step]}</h3>
                <span className="text-xs text-gray-600">{deadline ? `締切 ${deadline}（JST）` : "対象外（4・8・12月のみ）"}</span>
                {deadline && index >= currentIndex && today > deadline && <span className="rounded-full bg-amber-100 px-2 py-1 text-xs font-bold text-amber-900">期限超過</span>}
                {editing && <span className="rounded-full bg-emerald-100 px-2 py-1 text-xs font-bold text-emerald-900">入力できます</span>}
              </div>
              {qualitative && step === "setup" && <>
                <QualitativeFoundation defaultOpen={false} />
                <p className="text-sm text-gray-600">能力項目①〜⑤から1つ以上を選択してください。選択した項目についてのみ評価（0または10）が必要です。</p>
              </>}
              {sections[step].map(({ title, columns }) => (
                <div key={title} className="space-y-2">
                  <h4 className="text-sm font-bold text-gray-700">{title}</h4>
                  <div className={`grid gap-3 ${columns.length === 5 ? "sm:grid-cols-2 lg:grid-cols-3" : columns.length === 3 ? "md:grid-cols-3" : columns.length === 2 ? "md:grid-cols-2" : ""}`}>
                    {columns.map((fields) => <div key={fields[0].key} className="min-w-0 space-y-2">
                      {fields.map(({ key, label, type, partner, optional, competencyKey }) => {
                        const error = invalid.get(key);
                        const id = `goal-${key}`;
                        const notSelected = Boolean(competencyKey && !answers[competencyKey]?.trim());
                        const select = type === "score" || type === "competency";
                        const options = type === "score" ? ["0", "10"] : qualitativeCompetencyOptions;
                        const fieldProps = {
                          id, name: key, value: answers[key] ?? "", readOnly: !editing || pending, disabled: !deadline || notSelected,
                          "aria-invalid": error ? true as const : undefined, "aria-describedby": error ? `${id}-error` : undefined,
                          onChange: (event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => {
                            const value = event.target.value;
                            setAnswers((previous) => ({ ...previous, [key]: value }));
                            setErrors((previous) => previous.filter((item) => item.key !== key));
                          },
                          className: `mt-1 block w-full min-w-0 rounded-lg border px-2.5 py-2 text-sm text-gray-900 read-only:bg-gray-50 disabled:bg-gray-100 ${error ? "border-red-600 ring-1 ring-red-500" : "border-gray-300"}`,
                        };
                        return <div key={key}>
                          <label htmlFor={id} className="block text-xs font-bold text-gray-700">{label}{partner || (optional && type !== "competency") ? "（任意）" : ""}</label>
                          {competencyKey && answers[competencyKey] && <p className="mt-1 break-words text-xs text-gray-600">{answers[competencyKey]}</p>}
                          {select ? (
                            <select {...fieldProps} disabled={fieldProps.disabled || fieldProps.readOnly}>
                              <option value="">{notSelected ? "能力項目の指定なし" : type === "score" ? "選択してください" : "（指定なし）"}</option>
                              {fieldProps.value && !options.includes(fieldProps.value) && <option value={fieldProps.value}>{fieldProps.value}</option>}
                              {options.map((option) => <option key={option} value={option}>{option}</option>)}
                            </select>
                          ) : type === "area" ? <textarea rows={3} {...fieldProps} /> : <input {...fieldProps} type={type === "date" && (editing || /^\d{4}-\d{2}-\d{2}$/.test(answers[key] ?? "")) ? "date" : "text"} inputMode={type === "number" ? "decimal" : undefined} />}
                          {error && <p id={`${id}-error`} className="mt-1 text-xs font-semibold text-red-700">{error}</p>}
                        </div>;
                      })}
                    </div>)}
                  </div>
                </div>
              ))}
              {!qualitative && step === "monthly" && ["company", "team", "personal"].some((target) => answers[`${target}_progress`]) && (
                <p className="text-xs text-gray-600">進捗数値（旧形式、①〜③）：{["company", "team", "personal"].map((target) => answers[`${target}_progress`] || "—").join(" ／ ")}</p>
              )}
            </section>
          );
        })}
      </div>
      {message && <p role="status" className="rounded-lg bg-white p-3 text-sm font-semibold text-gray-800">{message}</p>}
      <div className="flex flex-wrap items-center justify-end gap-2">
        <button type="button" onClick={generateReport} disabled={reporting || pending} className={actionClass}>{reporting ? "生成中…" : "レポート生成"}</button>
        {canEdit && stage && <>
          <button type="button" onClick={() => save("draft")} disabled={pending} className={actionClass}>下書き保存</button>
          <button type="button" onClick={() => save("advance")} disabled={pending} className="rounded-xl bg-emerald-700 px-4 py-2 text-sm font-bold text-white disabled:opacity-50">{goalSubmitLabels[stage]}</button>
        </>}
        {record && <Link className="text-sm font-bold text-emerald-700 underline" href={`/approvals/goal-navigators/${encodeURIComponent(record.id)}#goal-history`}>コメント・進捗履歴</Link>}
      </div>
    </div>
  );
}
