import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { EsgRiskValidationError, normalizeEsgRiskIntake } from '../services/esgRiskRules.js';

const validInput = {
  title: '  Extreme weather disrupts operations  ', category: 'climate' as const, severity: 'high' as const,
  status: 'assessed' as const, owner: '  Resilience Office  ', riskScore: 0,
  mitigation: '  Maintain tested recovery plans and supplier alternatives.  ', linkedEnterpriseRiskId: '  RSK-100  ',
};

test('ESG Risk intake normalizes reviewed facts and optional canonical link', () => {
  const normalized = normalizeEsgRiskIntake(validInput);
  assert.equal(normalized.title, 'Extreme weather disrupts operations');
  assert.equal(normalized.owner, 'Resilience Office');
  assert.equal(normalized.riskScore, 0);
  assert.equal(normalized.linkedEnterpriseRiskId, 'RSK-100');
  assert.equal(normalizeEsgRiskIntake({ ...validInput, linkedEnterpriseRiskId: null }).linkedEnterpriseRiskId, null);
});

test('ESG Risk intake rejects caller identity and malformed risk facts', () => {
  assert.throws(() => normalizeEsgRiskIntake({ ...validInput, id: 'ESG-RISK-1' }), EsgRiskValidationError);
  assert.throws(() => normalizeEsgRiskIntake({ ...validInput, category: 'privacy' as never }), /Unsupported ESG Risk category/);
  assert.throws(() => normalizeEsgRiskIntake({ ...validInput, severity: 'urgent' as never }), /Unsupported ESG Risk severity/);
  assert.throws(() => normalizeEsgRiskIntake({ ...validInput, riskScore: 101 }), /from 0 to 100/);
  assert.throws(() => normalizeEsgRiskIntake({ ...validInput, mitigation: 'x' }), /between 2 and 2000/);
});

test('ESG Risk persistence atomically enforces the authenticated-workspace relationship', () => {
  const repository = readFileSync('src/repositories/esgRepo.ts', 'utf8');
  const routes = readFileSync('src/routes/esg.ts', 'utf8');
  const create = repository.slice(repository.indexOf('export async function createEsgRisk'), repository.indexOf('export async function listEsgKpis'));
  assert.match(create, /normalizeEsgRiskIntake\(input\)/);
  assert.match(create, /SELECT 1 FROM risks WHERE workspace_id=\$2 AND id=\$10/);
  assert.match(create, /throw new WorkspaceLinkValidationError/);
  assert.doesNotMatch(create, /input\.(id|title|category|riskScore|linkedEnterpriseRiskId)/);
  assert.match(routes, /validation = error instanceof EsgRiskValidationError/);
  assert.match(routes, /invalidLink \? 'INVALID_WORKSPACE_LINK'/);
});
