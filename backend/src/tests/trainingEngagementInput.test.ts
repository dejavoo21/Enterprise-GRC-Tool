import assert from 'node:assert/strict';
import test from 'node:test';
import { normalizeTrainingEngagementInput, TrainingEngagementInputError } from '../lib/trainingEngagementInput.js';

test('normalizes supported training engagement creation fields', () => {
  const result = normalizeTrainingEngagementInput({
    title: '  Annual awareness programme  ',
    engagementType: 'ongoing_program',
    estimatedUsers: 250,
    startDate: '2027-01-01',
    endDate: '2027-12-31',
    proposalUrl: 'https://example.test/proposal',
  });
  assert.deepEqual(result, {
    title: 'Annual awareness programme',
    engagementType: 'ongoing_program',
    estimatedUsers: 250,
    startDate: '2027-01-01',
    endDate: '2027-12-31',
    proposalUrl: 'https://example.test/proposal',
  });
});

test('partial updates reject empty and unsupported payloads', () => {
  assert.throws(() => normalizeTrainingEngagementInput({}, { partial: true }), TrainingEngagementInputError);
  assert.throws(
    () => normalizeTrainingEngagementInput({ status: 'completed' }, { partial: true }),
    /Unsupported training engagement fields: status/,
  );
  assert.throws(
    () => normalizeTrainingEngagementInput({ inventedField: true }, { partial: true }),
    /Unsupported training engagement fields: inventedField/,
  );
});

test('rejects invalid types, counts, dates and URLs', () => {
  assert.throws(() => normalizeTrainingEngagementInput({ title: 'Test', engagementType: 'unknown' }), /Engagement type is invalid/);
  assert.throws(() => normalizeTrainingEngagementInput({ estimatedUsers: 0 }, { partial: true }), /Estimated users/);
  assert.throws(() => normalizeTrainingEngagementInput({ startDate: 'next week' }, { partial: true }), /valid YYYY-MM-DD/);
  assert.throws(() => normalizeTrainingEngagementInput({ startDate: '2027-02-30' }, { partial: true }), /valid YYYY-MM-DD/);
  assert.throws(
    () => normalizeTrainingEngagementInput({ startDate: '2027-02-02', endDate: '2027-02-01' }, { partial: true }),
    /End date cannot be before start date/,
  );
  assert.throws(() => normalizeTrainingEngagementInput({ proposalUrl: 'http://example.test' }, { partial: true }), /must use HTTPS/);
});

test('preserves explicit empty optional values for field clearing', () => {
  assert.deepEqual(
    normalizeTrainingEngagementInput({ clientName: '', startDate: '', proposalUrl: '' }, { partial: true }),
    { clientName: '', startDate: '', proposalUrl: '' },
  );
});
