"use client";

import { useState, useTransition } from "react";
import { getEvaluationAccessSettingsAction, saveEvaluationAccessSettingsAction } from "@/lib/evaluationActions";
import type { EvaluationAccessMember, EvaluationAccessRole } from "@/lib/evaluationApproval";

const ROLE_LABELS: Record<"none" | EvaluationAccessRole, string> = {
  none: "承認なし",
  primary: "一次承認者",
  final: "最終承認者",
  viewer: "開発者（閲覧のみ）",
};

export default function EvaluationAccessSettings({ currentEmployeeId }: { currentEmployeeId: string }) {
  const [open, setOpen] = useState(false);
  const [staff, setStaff] = useState<{ id: string; name: string }[]>([]);
  const [members, setMembers] = useState<EvaluationAccessMember[]>([]);
  const [search, setSearch] = useState("");
  const [message, setMessage] = useState("");
  const [pending, startTransition] = useTransition();

  function load() {
    setOpen(true);
    setMessage("");
    startTransition(async () => {
      try {
        const result = await getEvaluationAccessSettingsAction();
        if (!result.ok) { setMessage(result.message); return; }
        setStaff(result.staff);
        setMembers(result.members);
      } catch { setMessage("権限設定の取得に失敗しました。"); }
    });
  }

  function updateMember(employeeId: string, checked: boolean, role: EvaluationAccessRole | null = null) {
    setMembers((previous) => {
      const existing = previous.find((member) => member.employeeId === employeeId);
      if (!checked) return previous.filter((member) => member.employeeId !== employeeId);
      if (existing) return previous.map((member) => member.employeeId === employeeId ? { ...member, role } : member);
      return [...previous, { employeeId, role }];
    });
  }

  function save() {
    startTransition(async () => {
      try {
        const result = await saveEvaluationAccessSettingsAction(members);
        setMessage(result.ok ? "権限を保存しました。すべての端末に反映されます。" : result.message);
      } catch { setMessage("権限の保存に失敗しました。"); }
    });
  }

  const names = new Set(staff.map((member) => member.id));
  const rows = [
    ...staff.filter((member) => member.name.includes(search)).map((member) => ({ ...member, employeeId: member.id })),
    ...members.filter((member) => !names.has(member.employeeId)).map((member) => ({ employeeId: member.employeeId, name: `スタッフ未登録（${member.employeeId}）` })),
  ];
  return (
    <section className="bg-white rounded-2xl border border-gray-200 shadow-sm p-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-bold text-gray-800">人事評価のアクセス権限</h2>
          <p className="text-xs text-gray-500 mt-1">一次・最終承認者は評価を編集できます。開発者（閲覧のみ）は全件の閲覧だけ可能です。「承認なし」は閲覧できません。</p>
        </div>
        <button type="button" onClick={() => open ? setOpen(false) : load()} className="border border-gray-300 rounded-lg px-3 py-2 text-sm font-bold text-gray-700">
          {open ? "閉じる" : "権限を設定"}
        </button>
      </div>
      {open && (
        <div className="mt-4 space-y-3">
          <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="スタッフ名で検索" className="w-full max-w-sm border border-gray-300 rounded-lg px-3 py-2 text-sm" />
          <div className="max-h-72 overflow-y-auto border border-gray-200 rounded-lg divide-y divide-gray-100">
            {rows.map((member) => {
              const access = members.find((item) => item.employeeId === member.employeeId);
              return (
                <div key={member.employeeId} className="flex flex-wrap items-center gap-3 px-3 py-2 text-sm text-gray-700">
                  <label className="flex min-w-52 flex-1 items-center gap-3">
                    <input type="checkbox" checked={Boolean(access)} disabled={pending || member.employeeId === currentEmployeeId} onChange={(event) => updateMember(member.employeeId, event.target.checked, access?.role ?? null)} />
                    {member.name}{member.employeeId === currentEmployeeId && <span className="text-xs text-gray-400">（ご自身）</span>}
                  </label>
                  <select aria-label={`${member.name}の承認役割`} value={access?.role ?? "none"} disabled={pending || !access} onChange={(event) => updateMember(member.employeeId, true, event.target.value === "none" ? null : event.target.value as EvaluationAccessRole)} className="border border-gray-300 rounded-lg px-2 py-1.5 text-sm bg-white disabled:bg-gray-50 disabled:text-gray-400">
                    {Object.entries(ROLE_LABELS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                  </select>
                </div>
              );
            })}
          </div>
          <p className="text-xs text-gray-500">一次承認者と最終承認者をそれぞれ1名以上設定してください。ご自身の権限を外す場合は、別の権限者に依頼してください。</p>
          <button type="button" disabled={pending || staff.length === 0} onClick={save} className="bg-slate-700 text-white rounded-lg px-4 py-2 text-sm font-bold disabled:opacity-50">権限を保存</button>
          {message && <p role="status" className="text-sm text-gray-700">{message}</p>}
        </div>
      )}
    </section>
  );
}
