"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import type { EvaluationNotification } from "@/lib/evaluationStore";

export default function EvaluationNotificationBell({ employeeId }: { employeeId: string }) {
  const [notifications, setNotifications] = useState<EvaluationNotification[]>([]);
  const [open, setOpen] = useState(false);
  const load = useCallback(() => {
    fetch("/api/evaluation-notifications", { cache: "no-store" })
      .then((response) => response.ok ? response.json() : { notifications: [] })
      .then((data) => setNotifications(Array.isArray(data.notifications) ? data.notifications : []))
      .catch(() => {});
  }, []);
  useEffect(() => {
    load();
    window.addEventListener("focus", load);
    return () => window.removeEventListener("focus", load);
  }, [employeeId, load]);

  const unread = notifications.filter((item) => !item.readAt).length;
  function markRead(id: string) {
    setNotifications((previous) => previous.map((item) => item.id === id ? { ...item, readAt: item.readAt ?? new Date().toISOString() } : item));
    void fetch("/api/evaluation-notifications", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id }),
    });
    setOpen(false);
  }

  return (
    <div className="relative">
      <button type="button" onClick={() => setOpen((value) => !value)} aria-label={`評価通知 ${unread}件`} className="relative text-xs font-bold text-gray-600 border border-gray-200 rounded-full px-3 py-1.5 hover:text-emerald-600">
        通知
        {unread > 0 && <span className="absolute -top-2 -right-2 min-w-5 h-5 px-1 rounded-full bg-rose-500 text-white text-[10px] flex items-center justify-center">{unread}</span>}
      </button>
      {open && (
        <div className="absolute right-0 top-9 w-72 bg-white rounded-xl border shadow-xl z-30 overflow-hidden">
          <p className="px-4 py-3 text-xs font-bold text-gray-700 border-b">評価の通知</p>
          {notifications.length === 0 ? <p className="px-4 py-5 text-xs text-gray-500">通知はありません</p> : notifications.map((item) => (
            <Link key={item.id} href="/mypage" onClick={() => markRead(item.id)} className={`block px-4 py-3 text-xs border-b last:border-b-0 hover:bg-emerald-50 ${item.readAt ? "text-gray-500" : "text-gray-800 font-bold bg-emerald-50/50"}`}>
              {item.title}<span className="block text-[10px] text-gray-400 mt-1">マイページで確認</span>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
