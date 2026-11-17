"use client";

import { useEffect, useMemo, useState, useTransition } from "react";
import type { EvaluationCool, EvaluationPeriod, EvaluationRecord } from "@/lib/evaluationStore";
import { computeEvaluation } from "@/lib/evaluationEngine";
import {
  createEvaluationPeriodAction,
  finalizeEvaluationRecordAction,
  generateEvaluationRecordsAction,
  getEvaluationRecordsAction,
  reopenEvaluationRecordAction,
  saveEvaluationRosterOrderAction,
  shareEvaluationRecordAction,
  type EvaluationApproverInfo,
  type EvaluationStaffInfo,
} from "@/lib/evaluationActions";
import { fetchMasters, masterSelectOptions } from "@/lib/mastersStore";
import type { EvaluationAccessRole, EvaluationApprovalStatus } from "@/lib/evaluationApproval";
import EvaluationDetailModal from "./EvaluationDetailModal";
import EvaluationAccessSettings from "./EvaluationAccessSettings";

const RANK_STYLES: Record<string, string> = {
  S: "bg-violet-100 text-violet-700 border-violet-200",
  A: "bg-emerald-100 text-emerald-700 border-emerald-200",
  B: "bg-sky-100 text-sky-700 border-sky-200",
  C: "bg-amber-100 text-amber-700 border-amber-200",
  D: "bg-orange-100 text-orange-700 border-orange-200",
  E: "bg-rose-100 text-rose-700 border-rose-200",
};
const FALLBACK_RANK_OPTIONS = ["S", "A", "B", "C", "D", "E"].map((value) => ({ value, label: value }));
const EMPLOYMENT_TYPES = ["正社員", "準社員", "パート", "アルバイト"];

type Filters = {
  employment: string;
  team: string;
  grade: string;
  currentRank: string;
  primary: string;
  final: string;
  rank: string;
  approval: string;
  shared: string;
};
const EMPTY_FILTERS: Filters = { employment: "", team: "", grade: "", currentRank: "", primary: "", final: "", rank: "", approval: "", shared: "" };

function employmentCategory(value: string): string {
  if (value.includes("正社員")) return "正社員";
  if (value.includes("準社員")) return "準社員";
  if (value.includes("パート")) return "パート";
  if (value.includes("アルバイト")) return "アルバイト";
  return value || "未設定";
}

function approvalKey(record: EvaluationRecord): string {
  if (record.status === "draft" && record.returnedAt) return "returned";
  return record.status;
}

function mergeOrder(saved: string[], records: EvaluationRecord[]): string[] {
  const ordered = saved.filter((id, index) => saved.indexOf(id) === index);
  const rest = records.map((record) => record.employeeId).filter((id) => !ordered.includes(id));
  return [...ordered, ...rest];
}

function Avatar({ name, photo, size = "w-9 h-9" }: { name: string; photo?: string; size?: string }) {
  if (photo) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img src={photo} alt={`${name}の顔写真`} draggable={false} className={`${size} shrink-0 rounded-full object-cover border border-gray-200`} />
    );
  }
  return <div className={`${size} shrink-0 rounded-full bg-emerald-100 text-emerald-700 flex items-center justify-center text-xs font-black`}>{name.slice(0, 1) || "？"}</div>;
}

function ApproverCell({ people, status, stage }: { people: EvaluationApproverInfo[]; status: EvaluationApprovalStatus; stage: "primary" | "final" }) {
  const approved = stage === "primary" ? status !== "draft" : status === "confirmed";
  const waiting = stage === "final" && status === "draft";
  const label = approved ? "承認済み" : stage === "primary" ? "一次承認待ち" : status === "primary_approved" ? "最終承認待ち" : "一次承認の完了待ち";
  return (
    <div className="min-w-36 space-y-1.5">
      <div className="flex flex-wrap items-center gap-1.5">
        {people.length > 0 ? people.map((person) => (
          <span key={person.employeeId} className="inline-flex items-center gap-1 text-[11px] font-bold text-gray-700">
            <Avatar name={person.name} photo={person.photo} size="w-5 h-5" />
            {person.name}
          </span>
        )) : <span className="text-xs text-gray-400">未設定</span>}
      </div>
      <span className={`inline-block text-[10px] font-bold px-2 py-0.5 rounded-full whitespace-nowrap ${approved ? "bg-emerald-100 text-emerald-700" : waiting ? "bg-gray-100 text-gray-500" : "bg-amber-100 text-amber-700"}`}>
        {label}
      </span>
    </div>
  );
}

function StatusBadge({ children, tone = "gray" }: { children: React.ReactNode; tone?: "gray" | "sky" | "emerald" | "rose" }) {
  const styles = { gray: "bg-gray-100 text-gray-600 border-gray-200", sky: "bg-sky-100 text-sky-700 border-sky-200", emerald: "bg-emerald-100 text-emerald-700 border-emerald-200", rose: "bg-rose-100 text-rose-700 border-rose-200" };
  return <span className={`inline-block text-[10px] font-bold px-2 py-1 rounded-full border whitespace-nowrap ${styles[tone]}`}>{children}</span>;
}

function FilterSelect({ value, onChange, label, options }: { value: string; onChange: (value: string) => void; label: string; options: { value: string; label: string }[] }) {
  return <select aria-label={`${label}で絞り込み`} value={value} onChange={(event) => onChange(event.target.value)} className="w-full min-w-24 border border-gray-200 rounded-md px-2 py-1 text-[11px] bg-white text-gray-700"><option value="">{label}: すべて</option>{options.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}</select>;
}

export default function EvaluationManager({
  initialPeriods,
  initialRecords,
  initialPeriodId,
  userName,
  currentEmployeeId,
  currentRole,
  initialStaff,
  initialOrder,
  primaryApprovers,
  finalApprovers,
}: {
  initialPeriods: EvaluationPeriod[];
  initialRecords: EvaluationRecord[];
  initialPeriodId: string | null;
  userName: string;
  currentEmployeeId: string;
  currentRole: EvaluationAccessRole | null;
  initialStaff: EvaluationStaffInfo[];
  initialOrder: string[];
  primaryApprovers: EvaluationApproverInfo[];
  finalApprovers: EvaluationApproverInfo[];
}) {
  const [periods, setPeriods] = useState(initialPeriods);
  const [records, setRecords] = useState(initialRecords);
  const [currentPeriodId, setCurrentPeriodId] = useState(initialPeriodId);
  const [selected, setSelected] = useState<EvaluationRecord | null>(null);
  const [search, setSearch] = useState("");
  const [filters, setFilters] = useState<Filters>(EMPTY_FILTERS);
  const [message, setMessage] = useState<string | null>(null);
  const [newYear, setNewYear] = useState(String(new Date().getFullYear()));
  const [newCool, setNewCool] = useState("1");
  const [pending, startTransition] = useTransition();
  const [rankOptions, setRankOptions] = useState(FALLBACK_RANK_OPTIONS);
  const [order, setOrder] = useState(() => mergeOrder(initialOrder, initialRecords));
  const [dragId, setDragId] = useState<string | null>(null);
  const [dragOverId, setDragOverId] = useState<string | null>(null);

  useEffect(() => {
    fetchMasters().then((masters) => {
      const options = masterSelectOptions(masters, "evaluationRank");
      if (options.length > 0) setRankOptions(options);
    }).catch(() => {});
  }, []);

  const currentPeriod = periods.find((period) => period.id === currentPeriodId) ?? null;
  const readOnly = currentRole === "viewer";
  const months = useMemo(() => currentPeriod?.months ?? [], [currentPeriod]);
  const staffById = useMemo(() => new Map(initialStaff.map((staff) => [staff.id, staff])), [initialStaff]);

  const orderedRows = useMemo(() => {
    const byEmployee = new Map(records.map((record) => [record.employeeId, record]));
    const orderedIds = mergeOrder(order, records);
    return orderedIds.map((id) => byEmployee.get(id)).filter((record): record is EvaluationRecord => Boolean(record)).map((record) => ({ record, computed: computeEvaluation(record, months) }));
  }, [records, months, order]);

  const rows = useMemo(() => orderedRows.filter(({ record, computed }) => {
    const query = search.trim().toLowerCase();
    if (query && !`${record.employeeName} ${record.teamLabel}`.toLowerCase().includes(query)) return false;
    const staff = staffById.get(record.employeeId);
    if (filters.employment && employmentCategory(staff?.employmentType || "") !== filters.employment) return false;
    if (filters.team && record.teamLabel !== filters.team) return false;
    if (filters.grade && record.stageGrade !== filters.grade) return false;
    if (filters.currentRank && (record.currentRank || "B") !== filters.currentRank) return false;
    if (filters.primary && !primaryApprovers.some((approver) => approver.employeeId === filters.primary)) return false;
    if (filters.final && !finalApprovers.some((approver) => approver.employeeId === filters.final)) return false;
    if (filters.rank && computed.rank.rank !== filters.rank) return false;
    if (filters.approval && approvalKey(record) !== filters.approval) return false;
    if (filters.shared === "shared" && !record.sharedAt) return false;
    if (filters.shared === "unshared" && record.sharedAt) return false;
    return true;
  }), [orderedRows, search, filters, staffById, primaryApprovers, finalApprovers]);

  const totals = useMemo(() => rows.reduce((acc, { record, computed }) => ({ current: acc.current + record.currentSalary, result: acc.result + computed.resultSalary, final: acc.final + computed.finalSalary }), { current: 0, result: 0, final: 0 }), [rows]);

  const options = useMemo(() => ({
    team: Array.from(new Set(records.map((record) => record.teamLabel))).sort(),
    grade: Array.from(new Set(records.map((record) => record.stageGrade))).sort(),
    currentRank: Array.from(new Set(records.map((record) => record.currentRank || "B"))).sort(),
    rank: Array.from(new Set(orderedRows.map((row) => row.computed.rank.rank))).sort(),
  }), [records, orderedRows]);

  function setFilter(key: keyof Filters, value: string) {
    setFilters((current) => ({ ...current, [key]: value }));
  }

  function refreshRecords(periodId: string) {
    startTransition(async () => {
      const next = await getEvaluationRecordsAction(periodId);
      setRecords(next);
      setOrder((current) => mergeOrder(current, next));
      setFilters(EMPTY_FILTERS);
    });
  }

  function switchPeriod(periodId: string) {
    setCurrentPeriodId(periodId);
    refreshRecords(periodId);
  }

  function handleCreatePeriod() {
    if (readOnly) return;
    const year = Number(newYear);
    const cool = Number(newCool) as EvaluationCool;
    if (!year || year < 2020 || year > 2100) {
      setMessage("年を正しく入力してください");
      return;
    }
    startTransition(async () => {
      const res = await createEvaluationPeriodAction(year, cool);
      if (!res.ok) { setMessage(res.message); return; }
      const exists = periods.some((period) => period.id === res.period.id);
      setPeriods((current) => exists ? current : [res.period, ...current].sort((a, b) => (b.months[0] || "").localeCompare(a.months[0] || "")));
      setCurrentPeriodId(res.period.id);
      refreshRecords(res.period.id);
      setMessage(`${res.period.label} を作成しました`);
    });
  }

  function handleGenerate() {
    if (readOnly || !currentPeriodId) return;
    if (!confirm("承認済みの定量・定性目標シートから評価レコードを生成・取込します。\n既存レコードは未入力の月のみ補完し、手動入力済みの値は上書きしません。よろしいですか？")) return;
    startTransition(async () => {
      const res = await generateEvaluationRecordsAction(currentPeriodId);
      if (!res.ok) { setMessage(res.message); return; }
      refreshRecords(currentPeriodId);
      setMessage(`評価レコードを ${res.created} 件生成、${res.updated} 件を最新化しました（定量・定性シートから自動取込）`);
    });
  }

  function handleSaved(record: EvaluationRecord) {
    setRecords((current) => current.map((item) => item.id === record.id ? record : item));
    setSelected(record);
  }

  function handleFinalize(record: EvaluationRecord) {
    if (readOnly) return;
    const isPrimary = record.status === "draft";
    if (!confirm(`【${isPrimary ? "一次" : "最終"}承認確認】${record.employeeName} さんの評価を${isPrimary ? "一次" : "最終"}承認します。よろしいですか？`)) return;
    startTransition(async () => {
      const res = await finalizeEvaluationRecordAction(record.id, record.finalComment ?? "");
      if (!res.ok) { setMessage(res.message); return; }
      handleSaved(res.record);
      setMessage(`${res.record.employeeName} さんの評価を${isPrimary ? "一次" : "最終"}承認しました`);
    });
  }

  function handleShare(record: EvaluationRecord) {
    if (readOnly) return;
    if (!confirm(`${record.employeeName} さんに確定評価と最終コメントを共有しますか？`)) return;
    startTransition(async () => {
      const res = await shareEvaluationRecordAction(record.id);
      if (!res.ok) { setMessage(res.message); return; }
      handleSaved(res.record);
      setMessage(`${res.record.employeeName} さんに評価を共有し、通知を送信しました`);
    });
  }

  function handleReopen(record: EvaluationRecord) {
    if (readOnly) return;
    if (!confirm(`${record.employeeName} さんの確定を取り消して再編集しますか？\n本人への共有は解除されます。`)) return;
    startTransition(async () => {
      const res = await reopenEvaluationRecordAction(record.id);
      if (!res.ok) { setMessage(res.message); return; }
      handleSaved(res.record);
      setMessage(`${res.record.employeeName} さんの評価を差し戻し状態に戻しました`);
    });
  }

  function applyOrder(next: string[]) {
    if (readOnly) return;
    const previous = order;
    const visible = new Set(next);
    let index = 0;
    const merged = mergeOrder(order, records).map((id) => visible.has(id) ? next[index++] : id);
    setOrder(merged);
    startTransition(async () => {
      const res = await saveEvaluationRosterOrderAction(merged);
      if (!res.ok) {
        setOrder(previous);
        setMessage(res.message || "並び順の保存に失敗しました");
      } else {
        setMessage("評価対象者の並び順を保存しました");
      }
    });
  }

  function move(employeeId: string, direction: -1 | 1) {
    const next = orderedRows.map(({ record }) => record.employeeId);
    const from = next.indexOf(employeeId);
    const to = from + direction;
    if (from < 0 || to < 0 || to >= next.length) return;
    [next[from], next[to]] = [next[to], next[from]];
    applyOrder(next);
  }

  function moveTo(draggedId: string, droppedId: string) {
    if (draggedId === droppedId) return;
    const ids = orderedRows.map(({ record }) => record.employeeId);
    const next = ids.filter((id) => id !== draggedId);
    const to = next.indexOf(droppedId);
    if (to < 0 || !ids.includes(draggedId)) return;
    next.splice(to, 0, draggedId);
    applyOrder(next);
  }

  return (
    <div className="min-h-screen bg-gray-50">
      <main className="max-w-[1600px] mx-auto px-4 py-10 space-y-6">
        <div className="flex items-end justify-between flex-wrap gap-4">
          <div><h1 className="text-2xl font-black text-gray-800 tracking-tight">人事評価管理</h1><p className="text-sm text-gray-500 mt-2">定量・定性目標の結果から評価を自動算出し、確認・修正のうえ確定します。（ログイン: {userName}）</p></div>
          <div className="flex items-center gap-2">
            <select aria-label="評価期間" className="border border-gray-300 rounded-lg px-3 py-2 text-sm bg-white" value={currentPeriodId ?? ""} onChange={(event) => switchPeriod(event.target.value)}>
              {periods.length === 0 ? <option value="">期間が未作成</option> : null}
              {periods.map((period) => <option key={period.id} value={period.id}>{period.cool ? period.label : `${period.label}（旧期間）`}</option>)}
            </select>
            {!readOnly && <button onClick={handleGenerate} disabled={!currentPeriodId || pending} className="bg-emerald-600 text-white text-sm font-bold px-4 py-2 rounded-lg hover:bg-emerald-700 disabled:opacity-50">評価レコード生成・取込</button>}
          </div>
        </div>

        {!readOnly && <EvaluationAccessSettings currentEmployeeId={currentEmployeeId} />}
        {readOnly && <p className="rounded-lg border border-sky-200 bg-sky-50 px-4 py-3 text-sm font-bold text-sky-700">開発者（閲覧のみ）: 全件の評価・コメント・承認履歴を閲覧できます。変更・承認・共有・権限設定はできません。</p>}

        <div className="bg-white rounded-2xl border border-gray-200 shadow-sm p-4 flex items-end gap-3 flex-wrap">
          {!readOnly ? <>
            <div><label className="block text-[10px] font-bold text-gray-400 uppercase tracking-wider mb-1">対象年</label><input value={newYear} onChange={(event) => setNewYear(event.target.value)} inputMode="numeric" className="border border-gray-300 rounded-lg px-3 py-2 text-sm w-24" /></div>
            <div><label className="block text-[10px] font-bold text-gray-400 uppercase tracking-wider mb-1">クール</label><select value={newCool} onChange={(event) => setNewCool(event.target.value)} className="border border-gray-300 rounded-lg px-3 py-2 text-sm bg-white"><option value="1">第1クール（1〜4月）</option><option value="2">第2クール（5〜8月）</option><option value="3">第3クール（9〜12月）</option></select></div>
            <button onClick={handleCreatePeriod} disabled={pending} className="bg-slate-700 text-white text-sm font-bold px-4 py-2 rounded-lg hover:bg-slate-800 disabled:opacity-50">期間を作成</button>
          </> : null}
          <div className="flex-1" />
          <input type="search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="名前・チームで検索" className="border border-gray-300 rounded-lg px-3 py-2 text-sm w-56" />
          <button type="button" onClick={() => { setFilters(EMPTY_FILTERS); setSearch(""); }} className="border border-gray-300 rounded-lg px-3 py-2 text-xs font-bold text-gray-600 hover:bg-gray-50">検索・フィルターをクリア</button>
        </div>

        {message ? <div className="bg-emerald-50 border border-emerald-200 text-emerald-700 text-sm rounded-lg px-4 py-3">{message}</div> : null}

        {!currentPeriodId ? <div className="bg-white rounded-2xl border border-gray-200 shadow-sm p-10 text-center text-sm text-gray-500">{readOnly ? "閲覧できる評価期間はまだありません。" : "まず「期間を作成」から評価対象のクールを作成してください。"}</div> : orderedRows.length === 0 ? <div className="bg-white rounded-2xl border border-gray-200 shadow-sm p-10 text-center text-sm text-gray-500">{readOnly ? "この期間の評価レコードはまだありません。" : "この期間の評価レコードはまだありません。「評価レコード生成」でスタッフ全員分を作成できます。"}</div> : (
          <div className="bg-white rounded-2xl border border-gray-200 shadow-sm overflow-hidden">
            <div className="px-4 py-3 border-b border-gray-100 flex items-center gap-3"><h2 className="text-sm font-black text-gray-800">評価対象者一覧</h2>{!readOnly && <span className="text-[11px] text-gray-400">行をドラッグして並び替えできます（順序は保存されます）</span>}<div className="flex-1" /><span className="text-xs text-gray-500 font-bold">{rows.length} / {orderedRows.length}名を表示</span></div>
            <div className="overflow-x-auto">
              <table className="w-full min-w-max text-sm">
                <thead>
                  <tr className="bg-slate-50 text-left text-xs text-gray-500 border-b border-gray-100">
                    <th className="sticky left-0 z-30 w-12 min-w-12 px-2 py-3 font-bold bg-slate-50 text-center">並替</th><th className="sticky left-12 z-30 w-56 min-w-56 px-4 py-3 font-bold bg-slate-50 border-r border-gray-200">名前</th><th className="px-3 py-3 font-bold">雇用形態</th><th className="px-3 py-3 font-bold">チーム</th><th className="px-3 py-3 font-bold">グレード</th><th className="px-3 py-3 font-bold text-center">現ランク</th><th className="px-3 py-3 font-bold">一次承認者・承認状況</th><th className="px-3 py-3 font-bold">最終承認者・承認状況</th><th className="px-3 py-3 font-bold text-center">月別達成率（全社）</th><th className="px-3 py-3 font-bold text-right">①現状基本給</th><th className="px-3 py-3 font-bold text-right">②評価結果</th><th className="px-3 py-3 font-bold text-right">③確定基本給</th><th className="px-3 py-3 font-bold text-right">③−①増減</th><th className="px-3 py-3 font-bold text-center">ランク</th><th className="px-3 py-3 font-bold text-center">承認状況・共有</th><th className="px-3 py-3" />
                  </tr>
                  <tr className="bg-slate-50 border-b border-gray-200 px-2">
                    <th className="sticky left-0 z-30 w-12 min-w-12 bg-slate-50" /><th className="sticky left-12 z-30 w-56 min-w-56 bg-slate-50 border-r border-gray-200" /><th className="px-2 py-2"><FilterSelect label="雇用形態" value={filters.employment} onChange={(value) => setFilter("employment", value)} options={EMPLOYMENT_TYPES.map((value) => ({ value, label: value }))} /></th><th className="px-2 py-2"><FilterSelect label="チーム" value={filters.team} onChange={(value) => setFilter("team", value)} options={options.team.map((value) => ({ value, label: value }))} /></th><th className="px-2 py-2"><FilterSelect label="グレード" value={filters.grade} onChange={(value) => setFilter("grade", value)} options={options.grade.map((value) => ({ value, label: value }))} /></th><th className="px-2 py-2"><FilterSelect label="現ランク" value={filters.currentRank} onChange={(value) => setFilter("currentRank", value)} options={options.currentRank.map((value) => ({ value, label: value }))} /></th><th className="px-2 py-2"><FilterSelect label="一次承認者" value={filters.primary} onChange={(value) => setFilter("primary", value)} options={primaryApprovers.map((approver) => ({ value: approver.employeeId, label: approver.name }))} /></th><th className="px-2 py-2"><FilterSelect label="最終承認者" value={filters.final} onChange={(value) => setFilter("final", value)} options={finalApprovers.map((approver) => ({ value: approver.employeeId, label: approver.name }))} /></th><th className="px-2 py-2" colSpan={5} /><th className="px-2 py-2"><FilterSelect label="ランク" value={filters.rank} onChange={(value) => setFilter("rank", value)} options={options.rank.map((value) => ({ value, label: value }))} /></th><th className="px-2 py-2 space-y-1"><FilterSelect label="承認状況" value={filters.approval} onChange={(value) => setFilter("approval", value)} options={[{ value: "draft", label: "未承認" }, { value: "returned", label: "差し戻し" }, { value: "primary_approved", label: "一次承認済み" }, { value: "confirmed", label: "最終承認済み" }]} /><FilterSelect label="本人共有" value={filters.shared} onChange={(value) => setFilter("shared", value)} options={[{ value: "shared", label: "共有済み" }, { value: "unshared", label: "未共有" }]} /></th><th />
                  </tr>
                </thead>
                <tbody>
                  {rows.map(({ record, computed }) => {
                    const staff = staffById.get(record.employeeId);
                    const position = orderedRows.findIndex((row) => row.record.employeeId === record.employeeId);
                    const approverStatus = record.status === "draft" ? "未承認" : record.status === "primary_approved" ? "一次承認済み" : "最終承認済み";
                    return (
                      <tr key={record.id} draggable={!readOnly} onDragStart={(event) => { if (readOnly) return; setDragId(record.employeeId); event.dataTransfer.effectAllowed = "move"; event.dataTransfer.setData("text/plain", record.employeeId); }} onDragEnd={() => { setDragId(null); setDragOverId(null); }} onDragOver={(event) => { if (readOnly) return; event.preventDefault(); event.dataTransfer.dropEffect = "move"; setDragOverId(record.employeeId); }} onDragLeave={() => setDragOverId((current) => current === record.employeeId ? null : current)} onDrop={(event) => { if (readOnly) return; event.preventDefault(); const dropped = dragId || event.dataTransfer.getData("text/plain"); setDragId(null); setDragOverId(null); if (dropped) moveTo(dropped, record.employeeId); }} className={`group border-b border-gray-100 hover:bg-slate-50 ${readOnly ? "" : "cursor-grab active:cursor-grabbing"} ${dragId === record.employeeId ? "opacity-40" : ""} ${dragOverId === record.employeeId && dragId !== record.employeeId ? "border-t-2 border-t-emerald-500" : ""}`}>
                        <td className="sticky left-0 z-20 w-12 min-w-12 px-1 py-3 bg-white group-hover:bg-slate-50"><div className="flex items-center justify-center gap-0.5">{!readOnly && <div className="flex flex-col"><button type="button" aria-label={`${record.employeeName}を上に移動`} disabled={position <= 0 || pending} onClick={() => move(record.employeeId, -1)} className="text-[10px] leading-3 text-gray-500 hover:text-emerald-600 disabled:opacity-20">▲</button><button type="button" aria-label={`${record.employeeName}を下に移動`} disabled={position < 0 || position >= orderedRows.length - 1 || pending} onClick={() => move(record.employeeId, 1)} className="text-[10px] leading-3 text-gray-500 hover:text-emerald-600 disabled:opacity-20">▼</button></div>}<span title={readOnly ? "閲覧専用" : "ドラッグして並び替え"} className="inline-flex items-center justify-center w-5 h-7 rounded border border-gray-300 bg-gray-50 text-base leading-none text-gray-500 select-none" aria-hidden="true">⠿</span></div></td>
                        <td className="sticky left-12 z-20 w-56 min-w-56 px-4 py-3 font-bold text-gray-800 bg-white group-hover:bg-slate-50 border-r border-gray-200"><div className="flex items-center gap-2"><Avatar name={record.employeeName} photo={staff?.photo} size="w-10 h-10" /><span className="whitespace-nowrap">{record.employeeName}</span></div></td>
                        <td className="px-3 py-3 text-gray-600 whitespace-nowrap">{staff?.employmentType || "未設定"}</td><td className="px-3 py-3 text-gray-600">{record.teamLabel}</td><td className="px-3 py-3 text-gray-600">{record.stageGrade}</td>
                        <td className="px-3 py-3 text-center"><span className={`inline-block text-xs font-black px-2 py-1 rounded-full border ${RANK_STYLES[(record.currentRank || "B").toUpperCase()] || RANK_STYLES.B}`}>{record.currentRank || "B"}</span></td>
                        <td className="px-3 py-3"><ApproverCell people={primaryApprovers} status={record.status} stage="primary" /></td>
                        <td className="px-3 py-3"><ApproverCell people={finalApprovers} status={record.status} stage="final" /></td>
                        <td className="px-3 py-3 text-center"><div className="flex items-center justify-center gap-1">{months.map((month, index) => { const rate = computed.monthlyCompanyRates[index]; return <span key={month} title={`${month.slice(5)}月: ${rate !== null ? `${rate}%` : "目標0または未入力"}`} className={`inline-block text-[10px] font-mono font-bold px-1.5 py-1 rounded-md border ${rate === null ? "bg-gray-50 text-gray-300 border-gray-200" : rate >= 100 ? "bg-emerald-50 text-emerald-700 border-emerald-200" : rate >= 70 ? "bg-amber-50 text-amber-700 border-amber-200" : "bg-rose-50 text-rose-700 border-rose-200"}`}>{month.slice(5)}: {rate !== null ? `${Math.round(rate)}%` : "—"}</span>; })}</div></td>
                        <td className="px-3 py-3 text-right font-mono text-gray-700">{record.currentSalary.toLocaleString()}</td><td className="px-3 py-3 text-right font-mono text-gray-700">{computed.resultSalary.toLocaleString()}</td><td className="px-3 py-3 text-right font-mono font-bold text-gray-900">{computed.finalSalary.toLocaleString()}</td><td className={`px-3 py-3 text-right font-mono font-bold ${computed.diffFromCurrent > 0 ? "text-emerald-600" : computed.diffFromCurrent < 0 ? "text-rose-600" : "text-gray-500"}`}>{computed.diffFromCurrent > 0 ? "+" : ""}{computed.diffFromCurrent.toLocaleString()}</td>
                        <td className="px-3 py-3 text-center"><span className={`inline-block text-xs font-black px-2 py-1 rounded-full border ${RANK_STYLES[computed.rank.rank]}`}>{computed.rank.rank} ({computed.totalScore})</span></td>
                        <td className="px-3 py-3 text-center"><StatusBadge tone={record.status === "confirmed" ? "emerald" : record.status === "primary_approved" ? "sky" : record.returnedAt ? "rose" : "gray"}>{record.status === "draft" && record.returnedAt ? "差し戻し" : approverStatus}</StatusBadge>{record.sharedAt ? <span className="block mt-1 text-[10px] font-bold text-emerald-600">本人共有済み</span> : <span className="block mt-1 text-[10px] text-gray-400">本人未共有</span>}</td>
                        <td className="px-3 py-3 text-right"><button onClick={() => setSelected(record)} className="text-xs font-bold text-slate-600 hover:text-slate-900 underline">詳細</button></td>
                      </tr>
                    );
                  })}
                  {rows.length === 0 ? <tr><td colSpan={16} className="px-4 py-10 text-center text-sm text-gray-400">検索・フィルターに一致する評価対象者がいません</td></tr> : null}
                  <tr className="bg-slate-50 font-bold"><td className="px-4 py-3 text-gray-800" colSpan={9}>合計（{rows.length}名）</td><td className="px-3 py-3 text-right font-mono">{totals.current.toLocaleString()}</td><td className="px-3 py-3 text-right font-mono">{totals.result.toLocaleString()}</td><td className="px-3 py-3 text-right font-mono">{totals.final.toLocaleString()}</td><td className="px-3 py-3 text-right font-mono">{(totals.final - totals.current > 0 ? "+" : "") + (totals.final - totals.current).toLocaleString()}</td><td colSpan={3} /></tr>
                </tbody>
              </table>
            </div>
          </div>
        )}

        <p className="text-xs text-gray-400">①現状基本給 → ②評価結果（号俸から自動算出）→ ③確定基本給（②＋手動調整額）。定量は期間内4か月（旧期間は3か月）の目標値・結果値から達成率を算出し、定性は0 / 10の二択で入力します。目標値0の達成率は「—」、該当ポイントは0です。</p>
      </main>

      {selected ? <EvaluationDetailModal key={`${selected.id}:${selected.status}:${selected.sharedAt ?? ""}`} record={selected} months={months} rankOptions={rankOptions} currentRole={currentRole} onClose={() => setSelected(null)} onSaved={handleSaved} onFinalize={handleFinalize} onShare={handleShare} onReopen={handleReopen} pending={pending} /> : null}
    </div>
  );
}
