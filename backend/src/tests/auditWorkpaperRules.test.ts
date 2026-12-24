import assert from 'node:assert/strict';
import test from 'node:test';
import { AuditWorkpaperValidationError, assertWorkpaperDecision, assertWorkpaperSubmission, normalizeAuditWorkpaperInput, normalizeWorkpaperReviewRationale } from '../services/auditWorkpaperRules.js';

const validInput = {
  engagementId: 'aeng-1',
  title: 'Access review sample',
  testingProcedures: ['Inspect access list', 'Reperform sample'],
  samplingNotes: 'Selected a risk-based sample.',
  evidenceCollection: ['EVID-001'],
  notes: 'No exceptions identified.',
  observations: ['Reviewer follow-up required'],
  versionTag: 'v1.0',
};

test('normalizes bounded workpaper metadata and owns attachment review state', () => {
  assert.deepEqual(normalizeAuditWorkpaperInput({ ...validInput, title: '  Access review sample  ' }), {
    ...validInput,
    title: 'Access review sample',
    attachments: [],
    reviewerSignoff: null,
  });
});

test('rejects unknown and caller-owned attachment or sign-off fields', () => {
  for (const field of ['attachments', 'reviewerSignoff', 'workspaceId', 'id']) {
    assert.throws(() => normalizeAuditWorkpaperInput({ ...validInput, [field]: 'spoofed' }), AuditWorkpaperValidationError);
  }
});

test('rejects missing, oversized, malformed and duplicate workpaper values', () => {
  assert.throws(() => normalizeAuditWorkpaperInput({ ...validInput, title: ' ' }), /Title is required/);
  assert.throws(() => normalizeAuditWorkpaperInput({ ...validInput, notes: 'x'.repeat(4001) }), /4000 characters or fewer/);
  assert.throws(() => normalizeAuditWorkpaperInput({ ...validInput, versionTag: 'version 1' }), /Version may contain only/);
  assert.throws(() => normalizeAuditWorkpaperInput({ ...validInput, observations: ['same', 'same'] }), /must not contain duplicate/);
  assert.throws(() => normalizeAuditWorkpaperInput({ ...validInput, evidenceCollection: 'EVID-001' }), /no more than 100 text entries/);
});

test('normalizes bounded review rationale', () => {
  assert.equal(normalizeWorkpaperReviewRationale('  Evidence and procedures reviewed.  '), 'Evidence and procedures reviewed.');
  assert.throws(() => normalizeWorkpaperReviewRationale('short'), /at least 10 characters/);
  assert.throws(() => normalizeWorkpaperReviewRationale('x'.repeat(2001)), /2000 characters or fewer/);
});

test('permits submission only from draft or rejected status', () => {
  assert.doesNotThrow(() => assertWorkpaperSubmission('draft', 'creator-1'));
  assert.doesNotThrow(() => assertWorkpaperSubmission('rejected', 'creator-1'));
  assert.throws(() => assertWorkpaperSubmission('in_review', 'creator-1'), /Only draft or rejected/);
  assert.throws(() => assertWorkpaperSubmission('approved', 'creator-1'), /Only draft or rejected/);
  assert.throws(() => assertWorkpaperSubmission('draft', null), /governed adoption/);
});

test('requires an independent reviewer for an in-review workpaper', () => {
  assert.doesNotThrow(() => assertWorkpaperDecision('in_review', 'submitter-1', 'reviewer-2'));
  assert.throws(() => assertWorkpaperDecision('draft', 'submitter-1', 'reviewer-2'), /not awaiting review/);
  assert.throws(() => assertWorkpaperDecision('in_review', 'reviewer-2', 'reviewer-2'), /different authorised reviewer/);
  assert.throws(() => assertWorkpaperDecision('in_review', null, 'reviewer-2'), /different authorised reviewer/);
});
