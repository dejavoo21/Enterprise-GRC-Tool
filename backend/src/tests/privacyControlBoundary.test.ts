import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

test('legacy Privacy controls remain read-only and cannot bypass canonical Controls governance', () => {
  const repository = readFileSync('src/repositories/privacyRepo.ts', 'utf8');
  const routes = readFileSync('src/routes/privacy.ts', 'utf8');
  const page = readFileSync('../frontend/src/pages/PrivacyDataGovernance.tsx', 'utf8');

  assert.match(repository, /list\('privacy_controls', workspaceId, mapControl/);
  assert.doesNotMatch(repository, /createPrivacyControlRecord|INSERT INTO privacy_controls/);
  assert.doesNotMatch(routes, /router\.(?:post|put|patch|delete)\('\/controls/);
  assert.match(page, /ControlGovernanceSummary controlIds=\{selectedDpia\.linkedControlIds\}/);
  assert.match(page, /linkedControlIds\.length.*controls/);
});
