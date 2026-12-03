import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import test from 'node:test';
import { EsgMaturityValidationError, normalizeEsgMaturityActor, normalizeEsgMaturityAssessment } from '../services/esgMaturityRules.js';

const valid = {
  level: 'defined' as const,
  score: 62,
  strengths: ['Board oversight is documented.'],
  priorities: ['Complete supplier coverage review.'],
  rationale: 'Reviewed against the approved ESG assessment criteria.',
  acknowledged: true,
};

test('normalizes a reviewed maturity assessment without deriving facts', () => {
  assert.deepEqual(normalizeEsgMaturityAssessment(valid), {
    level: 'defined',
    score: 62,
    strengths: ['Board oversight is documented.'],
    priorities: ['Complete supplier coverage review.'],
    rationale: 'Reviewed against the approved ESG assessment criteria.',
  });
});

test('rejects unsupported levels, scores, duplicate findings and missing acknowledgement', () => {
  for (const input of [
    { ...valid, level: 'advanced' },
    { ...valid, score: 100.5 },
    { ...valid, strengths: ['Repeated fact', ' repeated fact '] },
    { ...valid, acknowledged: false },
  ]) {
    assert.throws(() => normalizeEsgMaturityAssessment(input as never), EsgMaturityValidationError);
  }
  assert.throws(() => normalizeEsgMaturityActor('', 'reviewer@example.test'), EsgMaturityValidationError);
  assert.throws(() => normalizeEsgMaturityActor('user-1', ''), EsgMaturityValidationError);
});

test('maturity endpoint, repository and migration preserve reviewed provenance', async () => {
  const [routes, repository, migration, api, page, activityTargets] = await Promise.all([
    readFile(path.resolve(__dirname, '../routes/esg.ts'), 'utf8'),
    readFile(path.resolve(__dirname, '../repositories/esgRepo.ts'), 'utf8'),
    readFile(path.resolve(__dirname, '../../sql/migrations/20261203-esg-maturity-assessments.sql'), 'utf8'),
    readFile(path.resolve(__dirname, '../../../frontend/src/lib/api.ts'), 'utf8'),
    readFile(path.resolve(__dirname, '../../../frontend/src/pages/EsgManagement.tsx'), 'utf8'),
    readFile(path.resolve(__dirname, '../../../frontend/src/lib/activityTarget.ts'), 'utf8'),
  ]);

  assert.match(routes, /maturity-assessments[^]*requirePermission\('Reports', 'approve'\)/);
  assert.match(routes, /req\.authUser!\.userId/);
  assert.match(repository, /INSERT INTO esg_maturity_assessments/);
  assert.match(repository, /WHERE workspace_id=\$1 ORDER BY assessed_at DESC/);
  assert.match(migration, /assessed_by_user_id TEXT NOT NULL/);
  assert.match(migration, /assessed_by_email TEXT NOT NULL/);
  assert.doesNotMatch(migration, /UPDATE\s+esg_/i);
  assert.doesNotMatch(migration, /INSERT\s+INTO/i);
  assert.match(api, /recordEsgMaturityAssessment[\s\S]*\/esg\/maturity-assessments/);
  assert.match(page, /Record governed ESG maturity assessment/);
  assert.match(page, /LAFLO will not infer this level or score/);
  assert.match(page, /esg_maturity_assessment: state\?\.maturity\.assessmentHistory/);
  assert.match(activityTargets, /esg_maturity_assessment: 'Open ESG Maturity Assessment'/);
});
