import { test } from 'node:test';
import assert from 'node:assert/strict';
import { legacyGoalReviewUpdate } from '@/lib/legacyGoalReview';

const oldSheet = { kind: 'quantitative', status: 'submitted', answers: { goal: '旧データ' } };
const now = '2026-12-11T00:00:00Z';

test('legacy review preserves original answers and format for both sheet kinds', () => {
  for (const kind of ['quantitative', 'qualitative']) {
    const original = { ...oldSheet, kind };
    assert.deepEqual(legacyGoalReviewUpdate(original, 'approve', '', '担当者', now), {
      ...original, status: 'approved', approvedAt: now, approvedBy: '担当者', updatedAt: now, reviewedAt: now, reviewedBy: '担当者',
    });
    assert.deepEqual(legacyGoalReviewUpdate(original, 'reject', ' 理由 ', '担当者', now), {
      ...original, status: 'rejected', reviewComment: '理由', updatedAt: now, reviewedAt: now, reviewedBy: '担当者',
    });
  }
});

test('legacy review refuses modern sheets, non-submitted sheets and blank rejection reasons', () => {
  for (const sheet of [
    { ...oldSheet, quantitativeWorkflow: { period: '2026-12', stage: 'primary' } },
    { ...oldSheet, qualitativeWorkflow: { period: '2026-12', stage: 'secondary' } },
    ...['approved', 'rejected', 'draft'].map((status) => ({ ...oldSheet, status })),
  ]) assert.equal(legacyGoalReviewUpdate(sheet, 'approve', '', '担当者', now), null);
  assert.equal(legacyGoalReviewUpdate(oldSheet, 'reject', '  ', '担当者', now), null);
});
