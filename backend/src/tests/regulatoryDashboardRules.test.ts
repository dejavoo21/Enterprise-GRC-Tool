import assert from 'node:assert/strict';
import test from 'node:test';
import { isUpcomingRegulatoryDeadline } from '../services/regulatoryDashboardRules';

const now = new Date('2026-12-02T15:30:00Z');

test('upcoming regulatory deadlines include today and the 30-day boundary', () => {
  assert.equal(isUpcomingRegulatoryDeadline('2026-12-02', now), true);
  assert.equal(isUpcomingRegulatoryDeadline('2027-01-01', now), true);
});

test('upcoming regulatory deadlines exclude past and out-of-window dates', () => {
  assert.equal(isUpcomingRegulatoryDeadline('2026-12-01', now), false);
  assert.equal(isUpcomingRegulatoryDeadline('2027-01-02', now), false);
  assert.equal(isUpcomingRegulatoryDeadline('2026-07-29', now), false);
});

test('upcoming regulatory deadlines fail closed for invalid input', () => {
  assert.equal(isUpcomingRegulatoryDeadline(null, now), false);
  assert.equal(isUpcomingRegulatoryDeadline('not-a-date', now), false);
  assert.equal(isUpcomingRegulatoryDeadline('2026-12-15', now, -1), false);
});
