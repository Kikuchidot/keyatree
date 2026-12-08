import { test } from 'node:test';
import assert from 'node:assert/strict';
import { getAccessibleFeatures } from '@/lib/featureCatalog';
import { activeFavoriteFeature, visibleFavoriteIds } from '@/lib/favoriteFeatures';

test('previously saved navigator shortcuts open the live features, not their maintenance demos', () => {
  const catalog = getAccessibleFeatures(new Set());
  const savedIds = ['qualitative-goal-navigator-demo', 'goal-navigator-demo'];
  const liveRoutes = ['/qualitative-goal-navigator', '/goal-navigator'];

  assert.deepEqual(visibleFavoriteIds(savedIds, catalog), savedIds);
  assert.deepEqual(savedIds.map((id) => catalog.find((feature) => feature.id === id)?.href), liveRoutes);
  assert.deepEqual(liveRoutes.map((href) => activeFavoriteFeature(href, catalog)), savedIds);
});
