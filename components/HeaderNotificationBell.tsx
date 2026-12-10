"use client";

import { useCallback, useEffect, useId, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import type { EvaluationNotification } from "@/lib/evaluationStore";
import type { TaskNotification } from "@/lib/taskReminder";
import { mergeHeaderNotifications, taskReadStorageKey, unreadBadge } from "@/lib/headerNotifications";

async function fetchNotifications<Item>(url: string, signal: AbortSignal, optional = false): Promise<Item[]> {
  const response = await fetch(url, { cache: "no-store", signal });
  if (optional && response.status === 401) return [];
  if (!response.ok) throw new Error("Notification feed unavailable");
  const { notifications } = await response.json();
  if (!Array.isArray(notifications)) throw new Error("Invalid notification feed");
  return notifications;
}

function readTaskStorage(key: string): string[] {
  try {
    const value: unknown = JSON.parse(window.localStorage.getItem(key) ?? "[]");
    return Array.isArray(value) ? value.filter((id): id is string => typeof id === "string") : [];
  } catch {
    return [];
  }
}

export default function HeaderNotificationBell({ accountId }: { accountId: string }) {
  const [evaluations, setEvaluations] = useState<EvaluationNotification[]>([]);
  const [tasks, setTasks] = useState<TaskNotification[]>([]);
  const [evaluationReads, setEvaluationReads] = useState<ReadonlySet<string>>(new Set());
  const [taskReads, setTaskReads] = useState<ReadonlySet<string>>(new Set());
  const [loadState, setLoadState] = useState<"loading" | "ready" | "error">("loading");
  const [readFailed, setReadFailed] = useState(false);
  const [open, setOpen] = useState(false);
  const path = usePathname();
  const panelId = useId();
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const request = useRef<AbortController>(null);
  const storageKey = taskReadStorageKey(accountId);

  const load = useCallback(() => {
    request.current?.abort();
    const controller = new AbortController();
    request.current = controller;
    const { signal } = controller;
    const offset = new Date().getTimezoneOffset();
    void Promise.allSettled([
      fetchNotifications<EvaluationNotification>("/api/evaluation-notifications", signal, true),
      fetchNotifications<TaskNotification>(`/api/task-notifications?offset=${offset}`, signal),
    ]).then(([evaluationResult, taskResult]) => {
      if (signal.aborted) return;
      if (evaluationResult.status === "fulfilled") setEvaluations(evaluationResult.value);
      if (taskResult.status === "fulfilled") setTasks(taskResult.value);
      setLoadState(evaluationResult.status === "fulfilled" && taskResult.status === "fulfilled" ? "ready" : "error");
    });
  }, []);

  useEffect(() => {
    load();
    window.addEventListener("focus", load);
    return () => {
      window.removeEventListener("focus", load);
      request.current?.abort();
    };
  }, [path, load]);

  useEffect(() => {
    function sync(event?: StorageEvent) {
      if (!event || event.key === null || event.key === storageKey) {
        setTaskReads(new Set(readTaskStorage(storageKey)));
      }
    }
    sync();
    window.addEventListener("storage", sync);
    return () => window.removeEventListener("storage", sync);
  }, [storageKey]);

  useEffect(() => {
    if (!open) return;
    function closeOutside(event: PointerEvent) {
      if (event.target instanceof Node && !root.current?.contains(event.target)) setOpen(false);
    }
    function closeOnEscape(event: KeyboardEvent) {
      if (event.key !== "Escape") return;
      setOpen(false);
      trigger.current?.focus();
    }
    window.addEventListener("pointerdown", closeOutside);
    window.addEventListener("keydown", closeOnEscape);
    return () => {
      window.removeEventListener("pointerdown", closeOutside);
      window.removeEventListener("keydown", closeOnEscape);
    };
  }, [open]);

  const notifications = mergeHeaderNotifications(tasks, evaluations, taskReads, evaluationReads);
  const unread = notifications.filter((item) => !item.read).length;
  const badge = unreadBadge(unread);

  function visit(item: (typeof notifications)[number]) {
    setOpen(false);
    if (item.read) return;
    if (item.source === "task") {
      const next = new Set([...taskReads, ...readTaskStorage(storageKey), item.id]);
      setTaskReads(next);
      try {
        window.localStorage.setItem(storageKey, JSON.stringify([...next]));
      } catch {
        // Storage may be unavailable; retain the read state until this session ends.
      }
      return;
    }
    setReadFailed(false);
    setEvaluationReads((previous) => new Set([...previous, item.id]));
    void fetch("/api/evaluation-notifications", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: item.id }),
    }).then((response) => {
      if (!response.ok) throw new Error("Could not mark notification as read");
    }).catch(() => {
      setReadFailed(true);
      setEvaluationReads((previous) => {
        const next = new Set(previous);
        next.delete(item.id);
        return next;
      });
    });
  }

  return (
    <div ref={root} className="shrink-0 sm:relative">
      <button ref={trigger} type="button" onClick={() => { if (!open) load(); setOpen(!open); }}
        aria-label={`通知（未読${unread}件）`} aria-expanded={open} aria-controls={open ? panelId : undefined}
        className="relative whitespace-nowrap rounded-full border border-gray-200 px-2.5 py-1.5 text-xs font-bold text-gray-600 hover:text-emerald-600 max-sm:min-h-11 max-sm:min-w-11 sm:px-3">
        通知
        {badge && <span data-testid="notification-badge" aria-hidden="true" className="absolute -right-2 -top-2 flex h-5 min-w-5 items-center justify-center rounded-full bg-rose-600 px-1 text-[10px] text-white">{badge}</span>}
      </button>
      {open && (
        <section id={panelId} aria-label="通知一覧" className="absolute inset-x-2 top-full z-30 mt-1 overflow-hidden rounded-xl border bg-white shadow-xl sm:left-auto sm:right-0 sm:mt-2 sm:w-80">
          <p className="border-b px-4 py-3 text-xs font-bold text-gray-700">通知一覧</p>
          {readFailed && <p role="status" className="border-b px-4 py-2 text-xs text-rose-700">既読にできませんでした。もう一度お試しください。</p>}
          {loadState === "error" && <p role="status" className="border-b px-4 py-2 text-xs text-rose-700">通知の一部を取得できませんでした。</p>}
          {loadState === "loading" && <p role="status" className="px-4 py-5 text-xs text-gray-500">読み込み中…</p>}
          {loadState === "ready" && notifications.length === 0 && <p className="px-4 py-5 text-xs text-gray-500">通知はありません</p>}
          <ul className="max-h-[min(24rem,65dvh)] overflow-y-auto overscroll-contain">
            {notifications.map((item) => (
              <li key={`${item.source}:${item.id}`} className="border-b last:border-b-0">
                <Link href={item.href} onNavigate={() => visit(item)} className={`block break-words px-4 py-3 text-xs hover:bg-emerald-50 ${item.read ? "text-gray-500" : "bg-emerald-50/50 font-bold text-gray-800"}`}>
                  <span className="mb-1 block text-[10px] text-emerald-700">{item.label}{!item.read && " · 未読"}</span>
                  {item.title}<span className="mt-1 block font-normal text-gray-500">{item.detail}</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
