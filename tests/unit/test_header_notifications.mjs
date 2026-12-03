import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildNotifications } from '@/lib/taskReminder';
import { mergeHeaderNotifications, taskReadKey, taskReadStorageKey, unreadBadge } from '@/lib/headerNotifications';

const reminder = { id: 'rem-task', kind: 'reminder', taskId: 'task', level: 'today', title: '期限', detail: '営業', at: '2026-12-03' };
const evaluation = { id: 'rem-task', title: '評価', employeeId: 'member', recordId: 'record', createdAt: '2026-12-02' };

function badge(items) {
  return unreadBadge(items.filter(item => !item.read).length);
}

test('notifications from both sources count separately and disappear from the badge when read', () => {
  const noneRead = mergeHeaderNotifications([reminder], [evaluation], new Set(), new Set());
  assert.deepEqual(noneRead.map(item => item.href), ['/tasks/task', '/mypage']);
  assert.equal(badge(noneRead), '2');
  const tasksRead = new Set([taskReadKey(reminder)]);
  const oneRead = mergeHeaderNotifications([reminder], [evaluation], tasksRead, new Set());
  assert.equal(oneRead[0].source, 'evaluation');
  assert.equal(badge(oneRead), '1');
  assert.equal(badge(mergeHeaderNotifications([reminder], [evaluation], tasksRead, new Set([evaluation.id]))), null);
  assert.equal(badge(mergeHeaderNotifications([], [{ ...evaluation, readAt: '2026-12-03' }], new Set(), new Set())), null);
  assert.equal(unreadBadge(99), '99');
  assert.equal(unreadBadge(100), '99+');
});

test('task read markers are account specific and an escalated or rescheduled reminder is unread', () => {
  assert.notEqual(taskReadStorageKey('accountA'), taskReadStorageKey('accountB'));
  const reads = new Set([taskReadKey(reminder)]);
  for (const changed of [{ ...reminder, level: 'overdue' }, { ...reminder, at: '2026-12-04' }]) {
    assert.equal(badge(mergeHeaderNotifications([changed], [], reads, new Set())), '1');
  }
});

test('task feed preserves assigned reminders and owner reports at the browser day boundary', () => {
  const assigned = { id: 'due', title: '締切', ownerId: 'someone', deadline: '2026-12-03', category: '営業', status: 'in_progress', members: [{ id: 'member', role: 'assignee' }] };
  const reported = { id: 'reported', title: '完了', ownerId: 'member', status: 'completed', completedAt: '2026-12-02T10:00:00Z', members: [], messages: [] };
  const clock = new Date('2026-12-02T16:00:00Z');
  const list = buildNotifications([assigned, reported], 'member', clock, -540);
  assert.deepEqual(list.map(item => [item.id, item.level]), [['rem-due', 'today'], ['rep-reported', 'done']]);
  assert.deepEqual(buildNotifications([assigned, reported], 'outsider', clock, -540), []);
});
