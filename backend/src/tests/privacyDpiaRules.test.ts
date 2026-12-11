import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { assertDpiaDecision, assertDpiaSubmission, normalizeDpiaDraft, PrivacyDpiaValidationError } from '../services/privacyDpiaRules.js';

const validDraft = {
  assessmentName: '  Customer analytics DPIA  ', owner: '  Privacy Office  ', purpose: '  Assess privacy impact before processing begins.  ',
  riskRating: 'high' as const, likelihood: 40, impact: 70, controls: [], residualRisk: 30, reviewDate: '2027-01-31', evidence: [],
  linkedRiskIds: ['risk-1'], linkedControlIds: ['control-1'], linkedAssetIds: [], linkedAiSystemIds: [], linkedVendorIds: [], linkedEvidenceIds: [],
};

test('DPIA draft intake normalizes reviewed scoring and canonical links', () => {
  const normalized = normalizeDpiaDraft(validDraft);
  assert.equal(normalized.assessmentName, 'Customer analytics DPIA');
  assert.equal(normalized.owner, 'Privacy Office');
  assert.equal(normalized.approvalStatus, 'draft');
  assert.equal(normalized.reviewDate, '2027-01-31T00:00:00.000Z');
  assert.deepEqual(normalized.linkedRiskIds, ['risk-1']);
  assert.deepEqual(normalized.evidence, []);
});

test('DPIA draft rejects caller-owned decisions and provenance', () => {
  assert.throws(() => normalizeDpiaDraft({ ...validDraft, approvalStatus: 'approved' }), PrivacyDpiaValidationError);
  assert.throws(() => normalizeDpiaDraft({ ...validDraft, reviewedBy: 'reviewer' }), /system-managed/);
  assert.throws(() => normalizeDpiaDraft({ ...validDraft, submittedAt: '2026-12-03' }), /system-managed/);
});

test('DPIA draft rejects malformed scores, dates, and links', () => {
  assert.throws(() => normalizeDpiaDraft({ ...validDraft, riskRating: 'urgent' as never }), /Unsupported DPIA risk rating/);
  assert.throws(() => normalizeDpiaDraft({ ...validDraft, likelihood: 101 }), /0 to 100/);
  assert.throws(() => normalizeDpiaDraft({ ...validDraft, reviewDate: '31/01/2027' }), /valid ISO date/);
  assert.throws(() => normalizeDpiaDraft({ ...validDraft, linkedControlIds: ['control-1', 'control-1'] }), /must be unique/);
});

test('DPIA persistence revalidates draft and retains atomic creation history', () => {
  const repository = readFileSync('src/repositories/privacyRepo.ts', 'utf8');
  const routes = readFileSync('src/routes/privacy.ts', 'utf8');
  const create = repository.slice(repository.indexOf('export async function createDpiaRecord'), repository.indexOf('export async function getDpiaById'));
  assert.match(create, /normalizeDpiaDraft\(input\)/);
  assert.match(create, /WITH inserted AS/);
  assert.match(create, /privacy_dpia_events/);
  assert.doesNotMatch(create, /input\.riskRating|input\.reviewDate|new Date/);
  assert.match(routes, /error instanceof PrivacyDpiaValidationError/);
});

test('DPIA submission requires a mutable state and validated evidence', () => {
  assert.doesNotThrow(() => assertDpiaSubmission('draft', ['evidence-id']));
  assert.doesNotThrow(() => assertDpiaSubmission('rejected', ['evidence-id']));
  assert.throws(() => assertDpiaSubmission('draft', []), /evidence/);
  assert.throws(() => assertDpiaSubmission('approved', ['evidence-id']), /draft or rejected/);
});

test('DPIA decision requires pending review and an independent reviewer', () => {
  assert.doesNotThrow(() => assertDpiaDecision('in_review', 'creator', 'reviewer'));
  assert.throws(() => assertDpiaDecision('draft', 'creator', 'reviewer'), /pending review/);
  assert.throws(() => assertDpiaDecision('in_review', undefined, 'reviewer'), /creator provenance/);
  assert.throws(() => assertDpiaDecision('in_review', 'same', 'same'), /cannot approve or reject/);
});
