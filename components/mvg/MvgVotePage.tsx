"use client";

import { useEffect, useMemo, useState, useTransition } from "react";
import { getMvgStaffForVotingAction } from "@/lib/mvgActions";
import { MvgSentHistory } from "@/components/mvg/MvgRemovalPanels";
import VoteModal from "@/components/mvg/VoteModal";
import MvgCampaignBanner from "@/components/mvg/MvgCampaignBanner";
import type { MvgEvent } from "@/lib/mvgEventStore";
import { getMvgScheduleError, MVG_2027_PERIOD, MVG_2027_SCHEDULE, MVG_2027_START_AT } from "@/lib/mvgSchedule";

type SessionInfo = {
  name?: string;
  employeeId?: string;
};

function parseCookieSession(): SessionInfo | null {
  if (typeof document === "undefined") return null;
  const match = document.cookie.match(/kt_display_session=([^;]+)/);
  if (!match) return null;
  try {
    return JSON.parse(decodeURIComponent(match[1])) as SessionInfo;
  } catch {
    return null;
  }
}

export default function MvgVotePage({
  initialPeriod,
  initialStaff,
  initialPeriods,
  initialEvent,
}: {
  initialPeriod: string;
  initialStaff: { id: string; name: string; photo?: string; team?: string }[];
  initialPeriods: string[];
  initialEvent: MvgEvent | null;
}) {
  const [period, setPeriod] = useState(initialPeriod);
  const [staff, setStaff] = useState(initialStaff);
  const [periods, setPeriods] = useState(initialPeriods);
  const [event, setEvent] = useState(initialEvent);
  const [search, setSearch] = useState("");
  const [selected, setSelected] = useState<{ id: string; name: string; photo?: string } | null>(null);
  const [session, setSession] = useState<SessionInfo | null>(null);
  const [historyVersion, setHistoryVersion] = useState(0);
  const [now, setNow] = useState(() => Date.now());
  const [isPending, startTransition] = useTransition();

  useEffect(() => {
    setSession(parseCookieSession());
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  const isDemo = period === MVG_2027_PERIOD && event?.period === period && now < Date.parse(MVG_2027_START_AT);
  const scheduleError = (period === MVG_2027_PERIOD && getMvgScheduleError(MVG_2027_SCHEDULE, new Date(now))) || getMvgScheduleError(event, new Date(now)) || (!event ? "対象年度のMVGは開催されていません" : null);

  const filteredStaff = useMemo(() => {
    const q = search.trim();
    return staff.filter((s) =>
      s.name.includes(q) || (s.team ?? "").includes(q)
    );
  }, [staff, search]);

  function refresh() {
    startTransition(async () => {
      const res = await getMvgStaffForVotingAction(period);
      if (!res.ok) return;
      setStaff(res.staff);
      setPeriods(res.periods);
      setEvent(res.event);
    });
  }

  function handlePeriodChange(next: string) {
    setPeriod(next);
    startTransition(async () => {
      const res = await getMvgStaffForVotingAction(next);
      if (!res.ok) return;
      setStaff(res.staff);
      setEvent(res.event);
    });
  }

  return (
    <div className="min-h-screen bg-gray-50">
      <main className="max-w-5xl mx-auto px-4 py-6 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <h1 className="text-xl font-bold text-gray-800">Most Valuable Giver</h1>
            <p className="text-sm text-gray-500">スタッフ同士で「ありがとう」を投票し合い、年間で最も感謝を届けた人を表彰します。</p>
          </div>
          <select
            value={period}
            onChange={(e) => handlePeriodChange(e.target.value)}
            className="rounded-xl border border-gray-300 bg-white px-3 py-2 text-sm font-bold text-gray-800 focus:border-emerald-400 focus:outline-none"
          >
            {periods.map((p) => (
              <option key={p} value={p}>
                {p}年
              </option>
            ))}
          </select>
        </div>

        <MvgCampaignBanner compact />

        <MvgSentHistory version={historyVersion} />

        {isDemo ? (
          <div role="status" className="rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm font-bold text-amber-900">
            <span className="mr-2 rounded-full bg-amber-200 px-2 py-1 text-xs">デモ体験中</span>
            この投票は記録されません。本番投票は12月1日から始まります。
          </div>
        ) : scheduleError ? (
          <div role="status" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-bold text-rose-700">
            {scheduleError}
          </div>
        ) : null}

        <div className="bg-white rounded-2xl border shadow-sm p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <h2 className="text-base font-bold text-gray-800">投票するスタッフを選択</h2>
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="名前・チームで検索..."
              className="w-full sm:w-64 rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-emerald-400 focus:outline-none focus:ring-2 focus:ring-emerald-100"
            />
          </div>

          {isPending ? (
            <div className="flex items-center justify-center py-10">
              <span className="w-8 h-8 border-2 border-emerald-200 border-t-emerald-500 rounded-full animate-spin" />
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3">
              {filteredStaff.map((s) => (
                <button
                  key={s.id}
                  onClick={() => setSelected({ id: s.id, name: s.name, photo: s.photo })}
                  disabled={Boolean(scheduleError) && !isDemo}
                  className="flex flex-col items-center gap-2 rounded-xl border p-3 transition hover:border-emerald-400 hover:bg-emerald-50 text-left disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:border-gray-200 disabled:hover:bg-transparent"
                >
                  {s.photo ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={s.photo} alt={s.name} className="w-16 h-16 rounded-full object-cover" />
                  ) : (
                    <div className="w-16 h-16 rounded-full bg-emerald-500 text-white flex items-center justify-center text-xl font-bold">
                      {s.name.slice(0, 1)}
                    </div>
                  )}
                  <div className="text-center">
                    <p className="text-xs font-bold text-gray-800 line-clamp-1">{s.name}</p>
                    <p className="text-[10px] text-gray-500 line-clamp-1">{s.team}</p>
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>
      </main>

      {selected && session?.name ? (
        <VoteModal
          key={`${selected.id}-${isDemo}`}
          recipient={selected}
          giverName={session.name}
          giverId={session.employeeId}
          isDemo={isDemo}
          period={period}
          onClose={() => setSelected(null)}
          onVoted={() => {
            setSelected(null);
            setHistoryVersion((version) => version + 1);
            refresh();
          }}
        />
      ) : null}
    </div>
  );
}
