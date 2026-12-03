import { test } from 'node:test';
import assert from 'node:assert/strict';
import { initialNews, mergeNews, newsDate, publishedNews } from '@/lib/news';

test('published NEWS is newest first, with explicit order breaking same-date ties', () => {
  const previous = initialNews[0];
  const newest = { ...previous, id: 'release', date: '2026-12-03', startsOn: '2026-12-03', endsOn: '2026-12-03', order: 80 };
  const feed = mergeNews([
    newest,
    { ...newest, id: 'same-day', order: 90 },
    { ...newest, id: 'draft', published: false, order: 0 },
    { ...newest, id: 'scheduled', startsOn: '2026-12-04', endsOn: '', order: 0 },
  ]);
  const today = newsDate(Date.parse('2026-12-02T15:00:00Z'));
  assert.deepEqual(publishedNews(feed, today).map(item => item.id), ['release', 'same-day', 'n1', 'n2', 'n3', 'n4', 'n5']);
  assert.equal(publishedNews(feed, '2026-12-02')[0].id, 'n1');
  assert.equal(publishedNews(feed, '2026-12-04')[0].id, 'scheduled');
});
