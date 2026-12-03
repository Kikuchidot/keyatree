import type { EvaluationNotification } from "@/lib/evaluationStore";
import type { TaskNotification } from "@/lib/taskReminder";

export function taskReadStorageKey(accountId: string) {
  return `kt-task-notifications-read:${encodeURIComponent(accountId)}`;
}

export function taskReadKey(item: TaskNotification) {
  return JSON.stringify([item.id, item.at, item.level]);
}

export function mergeHeaderNotifications(
  tasks: TaskNotification[],
  evaluations: EvaluationNotification[],
  taskReads: ReadonlySet<string>,
  pendingEvaluationReads: ReadonlySet<string>,
) {
  const items = [
    ...tasks.map((item) => ({
      id: taskReadKey(item),
      source: "task" as const,
      label: item.kind === "report" ? "完了報告" : "タスク通知",
      title: item.title,
      detail: item.detail,
      at: item.at,
      href: `/tasks/${encodeURIComponent(item.taskId)}`,
      read: taskReads.has(taskReadKey(item)),
    })),
    ...evaluations.map((item) => ({
      id: item.id,
      source: "evaluation" as const,
      label: "評価の通知",
      title: item.title,
      detail: "マイページで確認",
      at: item.createdAt,
      href: "/mypage",
      read: Boolean(item.readAt) || pendingEvaluationReads.has(item.id),
    })),
  ];
  return items.sort((first, second) => Number(first.read) - Number(second.read) || second.at.localeCompare(first.at));
}

export function unreadBadge(unread: number) {
  return unread === 0 ? null : unread > 99 ? "99+" : String(unread);
}
