import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import test from 'node:test';

const root = path.resolve(__dirname, '../../..');
const read = (file: string) => readFile(path.join(root, file), 'utf8');

test('operational snapshot surfaces do not claim live telemetry', async () => {
  const [issues, overview, reports, landing, regulatory] = await Promise.all([
    read('frontend/src/pages/Issues.tsx'),
    read('frontend/src/pages/RiskOperationsOverview.tsx'),
    read('frontend/src/pages/RiskReportsWorkspace.tsx'),
    read('frontend/src/pages/RiskWorkspaceLanding.tsx'),
    read('frontend/src/pages/RegulatoryChangeManagement.tsx'),
  ]);

  assert.match(issues, /Current operational sources/);
  assert.match(issues, /Current recorded action volume/);
  assert.match(issues, /Current commentary/);
  assert.doesNotMatch(issues, /Live operational sources|compiling live issue records|Live insight|Current live snapshot|Live action distribution|Live commentary/);
  assert.match(overview, /Current concentration across active action sources/);
  assert.doesNotMatch(overview, /live action sources/);
  assert.match(reports, /Current snapshot/);
  assert.match(reports, /current recorded information/);
  assert.doesNotMatch(reports, /Current live snapshot|review the live information|Review live data/);
  assert.match(landing, /Risk workflows and recorded posture signals are available/);
  assert.doesNotMatch(landing, /live posture signals/);
  assert.match(regulatory, /Current recorded distribution across the obligations repository/);
  assert.doesNotMatch(regulatory, /Live distribution across the obligations repository/);
});
