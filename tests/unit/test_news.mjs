import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mergeNews, newsDate, parseNewsInput, publishedNews } from '@/lib/news';
import { canManageNews, isReservedNewsIdentity } from '@/lib/newsAccess';

test('NEWS starts with the existing five entries and preserves edits and deletions', () => {
  const initial = mergeNews([]);
  assert.deepEqual(initial.map(item => item.id), ['n1', 'n2', 'n3', 'n4', 'n5']);
  const modified = mergeNews([{ ...initial[3], title: "変更済み", order: 0 }, { id: 'n1', deleted: true }]);
  assert.deepEqual(modified.map(item => item.id), ['n2', 'n3', 'n4', 'n5']);
  assert.equal(modified[2].title, '変更済み');
});

test('publication honors Japanese calendar and never sends unpublished content', () => {
  assert.equal(newsDate(Date.parse('2026-12-02T15:00:00Z')), '2026-12-03');
  const [one, two, three] = mergeNews([]);
  const items = [{ ...one, startsOn: '2026-12-03', endsOn: '2026-12-03' }, { ...two, published: false }, { ...three, startsOn: '2026-12-04' }];
  assert.deepEqual(publishedNews(items, '2026-12-04').map(item => item.id), ['n3']);
  assert.deepEqual(publishedNews(items, '2026-12-03').map(item => item.id), ['n1']);
  assert.equal('published' in publishedNews(items, '2026-12-03')[0], false);
});

test('invalid dates, publication state and sorting input are rejected', () => {
  const [item] = mergeNews([]);
  assert.ok(parseNewsInput(item));
  assert.deepEqual(parseNewsInput({ ...item, order: -1 }), parseNewsInput(item));
  for (const change of [{ date: '2026-02-30' }, { published: 'true' }, { title: ' ' }, { startsOn: '2026-12-03', endsOn: '2026-12-02' }]) {
    assert.equal(parseNewsInput({ ...item, ...change }), null);
  }
});

test('authorization requires a matching account ID and email, not a general role', () => {
  const account = { id: 'acc_sugita', email: ' K.SUGITA@365KEYAKI.ONMICROSOFT.COM ' };
  assert.equal(canManageNews(account), true);
  assert.equal(canManageNews({ ...account, id: 'acc_s_sugita' }), false);
  assert.equal(canManageNews({ ...account, email: 'other@example.test', permissionId: 'admin' }), false);
  assert.equal(canManageNews(null), false);
  assert.equal(isReservedNewsIdentity({ id: 'different-id', email: account.email }), true);
  assert.equal(isReservedNewsIdentity({ id: account.id }), true);
});
