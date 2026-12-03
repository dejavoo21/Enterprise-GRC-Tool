import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import test from 'node:test';

const repository = readFileSync(
  resolve(process.cwd(), 'src/repositories/riskIntelligenceRepo.ts'),
  'utf8',
);

test('Risk Intelligence exposes only controls validated in the risk workspace', () => {
  assert.match(
    repository,
    /ARRAY_AGG\(DISTINCT c\.id\) FILTER \(WHERE c\.id IS NOT NULL\)[\s\S]*LEFT JOIN controls c ON c\.id = rc\.control_id AND c\.workspace_id = r\.workspace_id/,
  );
  assert.doesNotMatch(
    repository,
    /ARRAY_AGG\(DISTINCT rc\.control_id\) FILTER \(WHERE rc\.control_id IS NOT NULL\)/,
  );
});
