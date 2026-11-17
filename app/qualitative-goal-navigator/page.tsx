"use client";

import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import Link from "next/link";
import { Document, Packer, Paragraph, TextRun } from "docx";
import { jsPDF } from "jspdf";
import html2canvas from "html2canvas-pro";
import { saveNavigatorRecord, getMyNavigatorRecords, getMyProfile } from "@/lib/goalNavigatorActions";
import type { NavigatorRecord, RecordStatus } from "@/lib/goalNavigatorStore";
import { QUAL_DRAFT_BASE, nsKey } from "@/lib/goalStorage";
import AiAssist from "@/components/goal-navigator/AiAssist";
import ChatNavigator from "@/components/goal-navigator/ChatNavigator";
import QualitativeFoundation from "@/components/goal-navigator/QualitativeFoundation";
import QualitativeEvaluationGrid from "@/components/goal-navigator/QualitativeEvaluationGrid";
import QualitativeMessageGrid from "@/components/goal-navigator/QualitativeMessageGrid";
import QualitativeCompetencySection from "@/components/goal-navigator/QualitativeCompetencySection";
import RecordStatusBadge from "@/components/goal-navigator/RecordStatusBadge";
import BackButton from "@/components/BackButton";

function formatDate(iso?: string) {
  if (!iso) return "-";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "-";
  return `${date.getFullYear()}/${String(date.getMonth() + 1).padStart(2, "0")}/${String(date.getDate()).padStart(2, "0")} ${String(date.getHours()).padStart(2, "0")}:${String(date.getMinutes()).padStart(2, "0")}`;
}

const sampleAnswers: Record<string, string> = {
  name: "田中 花子",
  department: "管理部 > 総務課",
  category: "チームワーク",
  competency: "No.37 周囲と適切に連携しながら、目標達成に向けて協働している。",
  deadline: "2026年9月末",
  goal: "部門をまたいだ情報連携の精度を高め、総務対応のスピードを上げる。",
  action1: "毎週月曜に各部門の依頼状況を一覧化して共有する。",
  action2: "問い合わせ対応後、当日中に対応履歴を記録する。",
  action3: "月2回、営業部と連携課題の確認ミーティングを実施する。",
  confirm: "総務課として、他部署との連携品質を高める行動に集中する。",
};

const departmentOptions = [
  "営業部 > 第一営業課",
  "営業部 > 第二営業課",
  "管理部 > 総務課",
  "物件管理部 > 物件課",
  "経営管理部",
];
const categoryOptions = ["主体性", "チームワーク", "顧客志向", "改善推進"];
const competencyOptions = [
  { no: 12, text: "自ら課題を見つけ、必要な行動を主体的に起こしている。" },
  { no: 37, text: "周囲と適切に連携しながら、目標達成に向けて協働している。" },
  { no: 58, text: "相手の立場を理解し、期待を上回る対応を意識している。" },
  { no: 91, text: "現状を見直し、より良い進め方へ改善し続けている。" },
];

type Step =
  | "name"
  | "department"
  | "category"
  | "competency"
  | "deadline"
  | "goal"
  | "action1"
  | "action2"
  | "action3"
  | "confirm";

const flow: { key: Step; title: string; kind: "text" | "select" | "textarea"; prompt: string; placeholder?: string }[] = [
  { key: "name", title: "初期ヒアリング", kind: "text", prompt: "お名前を入力してください。", placeholder: "例：鈴木 一郎" },
  { key: "department", title: "初期ヒアリング", kind: "select", prompt: "部署を選択してください。" },
  { key: "category", title: "PRE-STEP C", kind: "select", prompt: "定性目標カテゴリを選択してください。" },
  { key: "competency", title: "PRE-STEP D", kind: "select", prompt: "コンピテンシーを選択してください。" },
  { key: "deadline", title: "STEP0", kind: "text", prompt: "期限を入力してください。", placeholder: "例：2025年9月末" },
  { key: "goal", title: "STEP0", kind: "textarea", prompt: "目標文を入力してください。", placeholder: "例：チーム内の報連相の質を高め、業務連携の精度を上げる。" },
  { key: "action1", title: "STEP1", kind: "textarea", prompt: "具体行動①を入力してください。", placeholder: "例：毎朝チーム共有事項を3分で整理して発信する。" },
  { key: "action2", title: "STEP1", kind: "textarea", prompt: "具体行動②を入力してください。", placeholder: "例：週1回、上長に相談事項を事前整理して共有する。" },
  { key: "action3", title: "STEP1", kind: "textarea", prompt: "具体行動③を入力してください。", placeholder: "例：引き継ぎ時にチェックリストを使って確認する。" },
  { key: "confirm", title: "STEP3", kind: "textarea", prompt: "最終確認です。必要なら補足メモを入力してください。", placeholder: "補足があれば入力" },
];

export default function QualitativeGoalNavigatorPage() {
  const reportRef = useRef<HTMLDivElement>(null);
  const [stepIndex, setStepIndex] = useState(0);
  const [uiMode, setUiMode] = useState<"step" | "chat">("step");
  const [submitted, setSubmitted] = useState(false);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [notice, setNotice] = useState("");
  const [recordId, setRecordId] = useState<string>("");
  const [isPending, startTransition] = useTransition();

  const [mode, setMode] = useState<"list" | "editor">("list");
  const [records, setRecords] = useState<NavigatorRecord[]>([]);
  const [loadingRecords, setLoadingRecords] = useState(true);
  const [activeStatus, setActiveStatus] = useState<RecordStatus | "new">("new");
  const [reviewComment, setReviewComment] = useState("");
  const [myName, setMyName] = useState<string>("");
  const [myDepartment, setMyDepartment] = useState<string>("");
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const readOnly = activeStatus === "submitted" || activeStatus === "approved";

  const current = flow[stepIndex];
  const progress = Math.round(((stepIndex + 1) / flow.length) * 100);
  const options = useMemo(() => {
    if (current.key === "department") return departmentOptions;
    if (current.key === "category") return categoryOptions;
    if (current.key === "competency") return competencyOptions.map((item) => `No.${item.no} ${item.text}`);
    return [] as string[];
  }, [current.key]);

  const currentValue = answers[current.key] ?? "";

  const refreshRecords = () => {
    setLoadingRecords(true);
    return getMyNavigatorRecords("qualitative")
      .then((recs) => setRecords(recs))
      .catch(() => setRecords([]))
      .finally(() => setLoadingRecords(false));
  };

  useEffect(() => {
    let alive = true;
    getMyNavigatorRecords("qualitative")
      .then((recs) => {
        if (alive) setRecords(recs);
      })
      .catch(() => {
        if (alive) setRecords([]);
      })
      .finally(() => {
        if (alive) setLoadingRecords(false);
      });
    getMyProfile()
      .then((p) => {
        if (alive && p) {
          setMyName(p.name || "");
          setMyDepartment(p.department || "");
        }
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, []);

  const startNew = () => {
    setAnswers({ name: myName, department: myDepartment });
    setRecordId("");
    setStepIndex(0);
    setSubmitted(false);
    setActiveStatus("new");
    setReviewComment("");
    setUiMode("step");
    setNotice("");
    setMode("editor");
  };

  const loadRecord = (record: NavigatorRecord) => {
    setAnswers(record.answers || {});
    setRecordId(record.id);
    setStepIndex(0);
    setActiveStatus(record.status);
    setReviewComment(record.reviewComment || "");
    setUiMode("step");
    setNotice("");
    setSubmitted(record.status === "submitted" || record.status === "approved");
    setMode("editor");
  };

  const backToList = () => {
    setMode("list");
    refreshRecords();
  };

  const onChange = (value: string) => {
    setAnswers((prev) => ({ ...prev, [current.key]: value }));
  };

  const next = () => {
    if (!currentValue.trim() && current.key !== "confirm") return;
    if (stepIndex === flow.length - 1) {
      setSubmitted(true);
      return;
    }
    setStepIndex((prev) => prev + 1);
  };

  const prev = () => {
    if (stepIndex === 0) return;
    setStepIndex((prev) => prev - 1);
  };

  const persistLocal = (nextRecordId?: string) => {
    window.localStorage.setItem(
      nsKey(QUAL_DRAFT_BASE),
      JSON.stringify({
        answers,
        stepIndex,
        submitted,
        recordId: nextRecordId ?? recordId,
        savedAt: new Date().toISOString(),
        status: submitted ? "submitted" : "draft",
      })
    );
  };

  // 保存名は「記入した月」に合わせた固定名称に統一する。
  // 例：2026年09月｜定性目標設定シート（記入日フィールドが無いため保存時点の月を使用）
  const recordTitle = () => {
    const raw = (answers.entry_date || "").trim();
    const d = raw ? new Date(raw) : new Date();
    const base = Number.isNaN(d.getTime()) ? new Date() : d;
    return `${base.getFullYear()}年${String(base.getMonth() + 1).padStart(2, "0")}月｜定性目標設定シート`;
  };

  const saveDraft = () => {
    startTransition(async () => {
      const result = await saveNavigatorRecord({
        id: recordId || undefined,
        kind: "qualitative",
        title: recordTitle(),
        department: answers.department || "",
        answers,
        status: "draft",
      });
      if (!result.ok) {
        setNotice(result.message);
        return;
      }
      setRecordId(result.record.id);
      persistLocal(result.record.id);
      setActiveStatus("draft");
      refreshRecords();
      setNotice("下書きを保存しました");
      window.setTimeout(() => setNotice(""), 2500);
    });
  };

  const submitForApproval = () => {
    startTransition(async () => {
      const result = await saveNavigatorRecord({
        id: recordId || undefined,
        kind: "qualitative",
        title: recordTitle(),
        department: answers.department || "",
        answers,
        status: "submitted",
      });
      if (!result.ok) {
        setNotice(result.message);
        return;
      }
      setRecordId(result.record.id);
      setSubmitted(true);
      persistLocal(result.record.id);
      setActiveStatus("submitted");
      refreshRecords();
      setNotice("承認依頼を送信しました");
      window.setTimeout(() => setNotice(""), 2500);
    });
  };

  const downloadWord = async () => {
    const doc = new Document({
      sections: [
        {
          children: [
            new Paragraph({ children: [new TextRun({ text: "定性目標設定レポート", bold: true, size: 32 })] }),
            new Paragraph(""),
            new Paragraph({ children: [new TextRun({ text: "表紙情報", bold: true })] }),
            new Paragraph(`名前：${answers.name || ""}`),
            new Paragraph(`所属チーム：${answers.department || ""}`),
            new Paragraph(`作成日：${new Date().toLocaleDateString("ja-JP")}`),
            new Paragraph({ children: [new TextRun({ text: "1. 目標", bold: true })] }),
            new Paragraph(`期限：${answers.deadline || ""}`),
            new Paragraph(`目標文：${answers.goal || ""}`),
            new Paragraph({ children: [new TextRun({ text: "2. 選択した定性目標", bold: true })] }),
            new Paragraph(`定性目標カテゴリ：${answers.category || ""}`),
            new Paragraph(`選択コンピテンシー：${answers.competency || ""}`),
            new Paragraph({ children: [new TextRun({ text: "3. 行動計画", bold: true })] }),
            new Paragraph(`・${answers.action1 || ""}`),
            new Paragraph(`・${answers.action2 || ""}`),
            new Paragraph(`・${answers.action3 || ""}`),
            new Paragraph(""),
            new Paragraph({ children: [new TextRun({ text: "この目標は、今日決めたこの一歩から始まります。", bold: true })] }),
          ],
        },
      ],
    });
    const blob = await Packer.toBlob(doc);
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "qualitative-goal-navigator-report.docx";
    a.click();
    URL.revokeObjectURL(url);
  };

  const printPdf = async () => {
    if (!reportRef.current) return;
    const canvas = await html2canvas(reportRef.current, {
      scale: 2,
      backgroundColor: "#ffffff",
    });
    const imageData = canvas.toDataURL("image/png");
    const pdf = new jsPDF({ unit: "mm", format: "a4" });
    const pdfWidth = 210;
    const pdfHeight = (canvas.height * pdfWidth) / canvas.width;
    pdf.addImage(imageData, "PNG", 0, 0, pdfWidth, pdfHeight);
    pdf.save("qualitative-goal-navigator-report.pdf");
  };

  const fillSample = () => {
    setAnswers(sampleAnswers);
    setStepIndex(0);
    setSubmitted(true);
    setNotice("サンプル回答を反映しました");
    window.setTimeout(() => setNotice(""), 2500);
  };

  return (
    <div className="min-h-screen bg-gray-50">
      
      {mode === "list" ? (
        <main className="max-w-4xl mx-auto px-4 py-8 space-y-6">
          <section className="bg-white rounded-3xl border shadow-sm overflow-hidden">
            <div className="bg-gradient-to-r from-blue-600 to-indigo-600 px-6 py-6">
              <p className="text-blue-100 text-xs font-semibold tracking-wide uppercase">Qualitative Goal Navigator</p>
              <h1 className="text-white text-2xl font-black mt-1">定性目標設定ナビゲーター</h1>
              <p className="text-blue-100 text-sm mt-2">新しく定性目標を作成するか、これまでの記録の続きを進められます。</p>
              <button
                onClick={startNew}
                className="mt-4 rounded-xl bg-white px-5 py-2.5 text-sm font-bold text-indigo-700 shadow-sm transition hover:bg-indigo-50"
              >
                ＋ 新しく定性目標を作成
              </button>
            </div>
            <div className="p-6">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-bold text-gray-800">これまでの記録</h2>
                <div className="flex items-center gap-3 text-xs">
                  <Link href="/qualitative-goal-navigator/history" className="text-indigo-600 hover:underline font-medium">保存履歴</Link>
                  <Link href="/approvals/goal-navigators" className="text-amber-600 hover:underline font-medium">承認一覧</Link>
                </div>
              </div>

              {loadingRecords ? (
                <p className="mt-6 text-sm text-gray-400">読み込み中...</p>
              ) : records.length === 0 ? (
                <div className="mt-6 rounded-2xl border border-dashed border-gray-200 bg-gray-50 p-8 text-center">
                  <p className="text-sm text-gray-500">まだ記録がありません。</p>
                  <button
                    onClick={startNew}
                    className="mt-4 rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-bold text-white transition hover:bg-indigo-700"
                  >
                    最初の定性目標を作成する
                  </button>
                </div>
              ) : (
                <ul className="mt-4 space-y-3">
                  {records.map((record) => {
                    const actionLabel =
                      record.status === "draft"
                        ? "続きを編集"
                        : record.status === "rejected"
                        ? "修正する"
                        : "内容を確認";
                    return (
                      <li
                        key={record.id}
                        className="rounded-2xl border border-gray-100 bg-white p-4 shadow-sm transition hover:border-indigo-200"
                      >
                        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                          <div className="space-y-1.5">
                            <div className="flex items-center gap-2">
                              <p className="text-sm font-bold text-gray-800">{record.title || "無題の目標"}</p>
                              <RecordStatusBadge status={record.status} />
                            </div>
                            {record.department && (
                              <p className="text-xs text-gray-500">{record.department}</p>
                            )}
                            <p className="text-[11px] text-gray-400">
                              更新 {formatDate(record.updatedAt)}
                              {record.submittedAt ? ` ・ 提出 ${formatDate(record.submittedAt)}` : ""}
                              {record.approvedAt ? ` ・ 承認 ${formatDate(record.approvedAt)}` : ""}
                            </p>
                            {record.status === "rejected" && record.reviewComment && (
                              <div className="mt-2 rounded-lg border border-rose-200 bg-rose-50 p-3">
                                <p className="text-[11px] font-bold text-rose-600">やり直し依頼のコメント</p>
                                <p className="mt-1 text-xs text-rose-700 leading-5 whitespace-pre-wrap">{record.reviewComment}</p>
                              </div>
                            )}
                          </div>
                          <button
                            onClick={() => loadRecord(record)}
                            className={`shrink-0 rounded-xl px-4 py-2 text-xs font-bold transition ${
                              record.status === "rejected"
                                ? "bg-rose-500 text-white hover:bg-rose-600"
                                : record.status === "draft"
                                ? "bg-indigo-600 text-white hover:bg-indigo-700"
                                : "border border-gray-200 text-gray-600 hover:bg-gray-50"
                            }`}
                          >
                            {actionLabel}
                          </button>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          </section>
        </main>
      ) : (
      <main className={`mx-auto px-4 py-8 grid gap-6 ${sidebarOpen ? "max-w-6xl lg:grid-cols-[1.2fr_0.8fr]" : "max-w-4xl lg:grid-cols-1"}`}>
        <section className="bg-white rounded-3xl border shadow-sm overflow-hidden">
          <div className="bg-gradient-to-r from-blue-600 to-indigo-600 px-6 py-5">
            <div className="flex items-center justify-between gap-3">
              <p className="text-blue-100 text-xs font-semibold tracking-wide uppercase">Qualitative Goal Navigator</p>
              <button
                onClick={backToList}
                className="rounded-lg bg-white/15 px-3 py-1.5 text-xs font-bold text-white backdrop-blur transition hover:bg-white/25"
              >
                ← 一覧へ戻る
              </button>
            </div>
            <h1 className="text-white text-2xl font-black mt-1">定性目標設定ナビゲーター</h1>
            <p className="text-blue-100 text-sm mt-2">選択式で定性目標と3つの行動計画を整理できます。</p>
            {activeStatus === "rejected" && reviewComment && (
              <div className="mt-4 rounded-xl border border-white/40 bg-white/15 p-3 backdrop-blur">
                <p className="text-[11px] font-bold text-white">やり直し依頼のコメント</p>
                <p className="mt-1 text-xs text-white/90 leading-5 whitespace-pre-wrap">{reviewComment}</p>
              </div>
            )}
            <div className="mt-4 flex flex-wrap items-center gap-3">
              <div className="inline-flex rounded-xl bg-white/15 p-1 backdrop-blur">
                <span className="rounded-lg bg-white px-3 py-1.5 text-xs font-bold text-indigo-700">
                  シート入力
                </span>
                <button
                  type="button"
                  disabled
                  aria-disabled="true"
                  title="AIアシスタント カミングスーン"
                  className="cursor-not-allowed rounded-lg px-3 py-1.5 text-xs font-bold text-white/50"
                >
                  AIアシスタント カミングスーン
                </button>
              </div>
              <button
                type="button"
                onClick={() => setSidebarOpen((v) => !v)}
                className="rounded-xl bg-white/15 px-3 py-1.5 text-xs font-bold text-white backdrop-blur transition hover:bg-white/25"
              >
                {sidebarOpen ? "詳細パネルを閉じて広く使う" : "進捗・履歴などの詳細パネルを開く"}
              </button>
            </div>
          </div>

          {!submitted ? (
            <div className="space-y-5 p-6">
              {notice ? (
                <div className="rounded-xl border border-indigo-200 bg-indigo-50 px-4 py-3 text-sm font-medium text-indigo-700">
                  {notice}
                </div>
              ) : null}

              {/* 基本情報（名前・部署・グレードはログイン情報から自動取得） */}
              <section className="rounded-2xl border border-gray-200 bg-white shadow-sm">
                <div className="rounded-t-2xl border-b border-gray-100 bg-gray-50 px-5 py-4">
                  <p className="text-base font-black text-gray-900">基本情報</p>
                  <p className="mt-0.5 text-xs font-bold text-gray-500">
                    名前・所属チームはログイン情報から自動取得されます。
                  </p>
                </div>
                <div className="grid grid-cols-1 gap-4 px-5 py-5 sm:grid-cols-2 lg:grid-cols-4">
                  <label className="block">
                    <span className="mb-1 block text-xs font-bold text-gray-600">記入日</span>
                    <input
                      type="date"
                      value={answers.entry_date ?? ""}
                      onChange={(e) => setAnswers((prev) => ({ ...prev, entry_date: e.target.value }))}
                      disabled={readOnly}
                      className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm font-bold text-gray-900 focus:border-indigo-400 focus:outline-none focus:ring-2 focus:ring-indigo-100 disabled:bg-gray-50"
                    />
                  </label>
                  {[
                    ["名前", answers.name || myName],
                    ["所属チーム", answers.department || myDepartment],
                  ].map(([label, val]) => (
                    <div key={label}>
                      <span className="mb-1 block text-xs font-bold text-gray-600">{label}</span>
                      <div className="w-full rounded-lg border border-gray-200 bg-gray-50 px-3 py-2 text-sm font-bold text-gray-800">
                        {val || <span className="text-gray-400">未設定</span>}
                      </div>
                    </div>
                  ))}
                </div>
              </section>

              <QualitativeFoundation defaultOpen />
              <QualitativeEvaluationGrid
                answers={answers}
                onChange={(key, val) => setAnswers((prev) => ({ ...prev, [key]: val }))}
                disabled={readOnly}
              />
              <QualitativeMessageGrid
                answers={answers}
                onChange={(key, val) => setAnswers((prev) => ({ ...prev, [key]: val }))}
                disabled={readOnly}
              />
              <QualitativeCompetencySection
                answers={answers}
                onChange={(key, val) => setAnswers((prev) => ({ ...prev, [key]: val }))}
                disabled={readOnly}
              />

              <div className="flex flex-wrap items-center justify-end gap-3">
                <button
                  onClick={saveDraft}
                  disabled={isPending || readOnly}
                  className="rounded-xl border border-indigo-200 bg-indigo-50 px-5 py-3 text-sm font-bold text-indigo-600 transition hover:bg-indigo-100 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {isPending ? "保存中..." : "下書き保存"}
                </button>
                <button
                  onClick={() => setSubmitted(true)}
                  className="rounded-xl bg-indigo-600 px-6 py-3 text-sm font-bold text-white transition hover:bg-indigo-700"
                >
                  レポート生成
                </button>
              </div>
            </div>
          ) : (
            <div className="p-6 space-y-6">
              <div className="bg-indigo-50 border border-indigo-200 rounded-2xl px-5 py-4">
                <p className="text-indigo-700 text-sm font-bold">定性目標レポートを生成しました</p>
                <p className="text-indigo-600 text-xs mt-1">入力内容をシートと同じ形式で確認できます。</p>
              </div>

              <div ref={reportRef} className="border rounded-2xl overflow-hidden bg-white">
                <div className="bg-gray-50 px-5 py-4 border-b">
                  <h2 className="text-lg font-bold text-gray-800">定性目標設定シート</h2>
                </div>
                <div className="p-5 space-y-5">
                  <section className="rounded-2xl border border-gray-200 bg-white shadow-sm">
                    <div className="rounded-t-2xl border-b border-gray-100 bg-gray-50 px-5 py-4">
                      <p className="text-base font-black text-gray-900">基本情報</p>
                    </div>
                    <div className="grid grid-cols-1 gap-4 px-5 py-5 sm:grid-cols-2 lg:grid-cols-4">
                      {[
                        ["記入日", answers.entry_date || "未入力"],
                        ["名前", answers.name || myName || "未設定"],
                        ["所属チーム", answers.department || myDepartment || "未設定"],
                      ].map(([label, val]) => (
                        <div key={label}>
                          <span className="mb-1 block text-xs font-bold text-gray-600">{label}</span>
                          <div className="w-full rounded-lg border border-gray-200 bg-gray-50 px-3 py-2 text-sm font-bold text-gray-800">
                            {val}
                          </div>
                        </div>
                      ))}
                    </div>
                  </section>

                  <QualitativeFoundation defaultOpen={false} />
                  <QualitativeEvaluationGrid answers={answers} onChange={() => {}} disabled />
                  <QualitativeMessageGrid answers={answers} onChange={() => {}} disabled />
                  <QualitativeCompetencySection answers={answers} onChange={() => {}} disabled />
                </div>
              </div>

              {notice ? (
                <div className="mb-3 rounded-xl border border-indigo-200 bg-indigo-50 px-4 py-3 text-sm font-medium text-indigo-700">
                  {notice}
                </div>
              ) : null}
              <div className="flex flex-wrap gap-3">
                {!readOnly && (
                  <button
                    onClick={() => setSubmitted(false)}
                    className="px-5 py-3 rounded-xl border border-gray-200 text-sm text-gray-500 hover:bg-gray-50 transition"
                  >
                    もう一度入力
                  </button>
                )}
                {!readOnly && (
                  <button
                    onClick={submitForApproval}
                    disabled={isPending}
                    className="px-5 py-3 rounded-xl bg-amber-500 text-sm text-white font-bold hover:bg-amber-600 transition disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    {isPending ? "送信中..." : activeStatus === "rejected" ? "修正して再申請" : "承認依頼を送信"}
                  </button>
                )}
                {readOnly && (
                  <span className="px-5 py-3 text-sm font-medium text-gray-400">
                    {activeStatus === "approved" ? "承認済みのため編集できません" : "承認待ちのため編集できません"}
                  </span>
                )}
              </div>
            </div>
          )}
        </section>

        {sidebarOpen && (
        <aside className="space-y-6">
          <div className="bg-white rounded-3xl border shadow-sm p-5">
            <h3 className="text-sm font-bold text-gray-800 mb-4">保存・履歴</h3>
            <div className="flex flex-col gap-2">
              <Link href="/qualitative-goal-navigator/history" className="text-sm text-indigo-600 hover:underline font-medium">
                定性目標の保存履歴を見る
              </Link>
              <Link href="/approvals/goal-navigators" className="text-sm text-amber-600 hover:underline font-medium">
                承認一覧を見る
              </Link>
            </div>
          </div>

          <div className="bg-white rounded-3xl border shadow-sm p-5">
            <h3 className="text-sm font-bold text-gray-800 mb-4">この画面でできること</h3>
            <ul className="space-y-2 text-sm text-gray-600 leading-6">
              <li>・初期ヒアリング → PRE-STEP → 目標入力</li>
              <li>・選択肢ベースの定性目標設定</li>
              <li>・行動3つの必須入力</li>
              <li>・レポート形式の確認</li>
            </ul>
          </div>

          <div className="bg-white rounded-3xl border shadow-sm p-5">
            <h3 className="text-sm font-bold text-gray-800 mb-4">入力サマリー</h3>
            <div className="space-y-3 text-sm">
              {[
                ["名前", answers.name],
                ["所属チーム", answers.department],
                ["カテゴリ", answers.category],
                ["コンピテンシー", answers.competency],
                ["期限", answers.deadline],
                ["目標", answers.goal],
              ].map(([label, val]) => (
                <div key={label as string}>
                  <p className="text-xs text-gray-400">{label}</p>
                  <p className="text-gray-700 leading-6">{(val as string) || "未入力"}</p>
                </div>
              ))}
            </div>
          </div>
        </aside>
        )}
      </main>
      )}
    </div>
  );
}