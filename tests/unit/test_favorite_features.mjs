import { test } from 'node:test';
import assert from 'node:assert/strict';
import { getAccessibleFeatures } from '@/lib/featureCatalog';
import { activeFavoriteFeature, FAVORITE_FEATURE_LIMIT, parseFavoriteFeatureIds, visibleFavoriteIds } from '@/lib/favoriteFeatures';

test('favorites accept an ordered, unique list of at most twelve IDs', () => {
  const maximum = Array.from({ length: FAVORITE_FEATURE_LIMIT }, (_, index) => `feature-${index}`);
  assert.deepEqual(parseFavoriteFeatureIds(maximum), maximum);
  assert.deepEqual(parseFavoriteFeatureIds([]), []);
  for (const invalid of [null, 'tasks', ['tasks', 'tasks'], ['../accounts'], [{}], [...maximum, 'extra']]) {
    assert.equal(parseFavoriteFeatureIds(invalid), null);
  }
});

test('the catalog hides restricted entries unless individually granted', () => {
  const regular = getAccessibleFeatures(new Set());
  const scoped = getAccessibleFeatures(new Set(['news', 'approvals']));
  const ids = ['docs', 'goal-approvals', 'unknown', 'news-admin', 'tasks', 'accounts-admin'];
  assert.deepEqual(visibleFavoriteIds(ids, regular), ['docs', 'tasks']);
  assert.deepEqual(visibleFavoriteIds(ids, scoped), ['docs', 'goal-approvals', 'news-admin', 'tasks']);
  assert.equal(regular.find(({ id }) => id === 'tasks').newTab, true);
});

test('the deepest matching feature is active, without matching a sibling prefix', () => {
  const features = getAccessibleFeatures(new Set(['mvg']));
  assert.equal(activeFavoriteFeature('/mvg/admin/', features), 'mvg-admin');
  assert.equal(activeFavoriteFeature('/tasks/channels', features), 'tasks');
  assert.equal(activeFavoriteFeature('/tasks/42', features), 'task-list');
  assert.equal(activeFavoriteFeature('/taskscape', features), undefined);
});
