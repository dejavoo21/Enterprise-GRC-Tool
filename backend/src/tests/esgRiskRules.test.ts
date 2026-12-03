import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { EsgRiskValidationError, normalizeEsgRiskIntake, normalizeEsgRiskTransition } from '../services/esgRiskRules.js';

const validInput = {
  title: '  Extreme weather disrupts operations  ', category: 'climate' as const, severity: 'high' as const,
  owner: '  Resilience Office  ', riskScore: 0,
  mitigation: '  Maintain tested recovery plans and supplier alternatives.  ', linkedEnterpriseRiskId: '  RSK-100  ',
};

test('ESG Risk intake normalizes reviewed facts and optional canonical link', () => {
  const normalized = normalizeEsgRiskIntake(validInput);
  assert.equal(normalized.title, 'Extreme weather disrupts operations');
  assert.equal(normalized.owner, 'Resilience Office');
  assert.equal(normalized.riskScore, 0);
  assert.equal(normalized.status, 'identified');
  assert.equal(normalized.linkedEnterpriseRiskId, 'RSK-100');
  assert.equal(normalizeEsgRiskIntake({ ...validInput, linkedEnterpriseRiskId: null }).linkedEnterpriseRiskId, null);
});

test('ESG Risk intake rejects caller identity and malformed risk facts', () => {
  assert.throws(() => normalizeEsgRiskIntake({ ...validInput, id: 'ESG-RISK-1' }), EsgRiskValidationError);
  assert.throws(() => normalizeEsgRiskIntake({ ...validInput, status: 'closed' }), /start in the identified state/);
  assert.throws(() => normalizeEsgRiskIntake({ ...validInput, category: 'privacy' as never }), /Unsupported ESG Risk category/);
  assert.throws(() => normalizeEsgRiskIntake({ ...validInput, severity: 'urgent' as never }), /Unsupported ESG Risk severity/);
  assert.throws(() => normalizeEsgRiskIntake({ ...validInput, riskScore: 101 }), /from 0 to 100/);
  assert.throws(() => normalizeEsgRiskIntake({ ...validInput, mitigation: 'x' }), /between 2 and 2000/);
});

test('browser and route do not accept a false initial lifecycle outcome', () => {
  const modal = readFileSync('../frontend/src/components/EsgEntryModal.tsx', 'utf8');
  const validation = readFileSync('src/services/esgValidation.ts', 'utf8');
  const start = modal.indexOf("risk: { title: 'Add ESG risk'");
  const end = modal.indexOf("\n  ] },", start);
  const risk = modal.slice(start, end);
  assert.doesNotMatch(risk, /name: 'status'/);
  assert.match(validation, /'\/risks': \['title', 'category', 'severity', 'owner', 'riskScore', 'mitigation'\]/);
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

test('ESG Risk lifecycle permits reviewed assessment, treatment, acceptance and closure only', () => {
  assert.deepEqual(normalizeEsgRiskTransition('identified', 'assessed', 'The recorded exposure and score were reviewed.'), {
    status: 'assessed', rationale: 'The recorded exposure and score were reviewed.',
  });
  assert.equal(normalizeEsgRiskTransition('assessed', 'mitigating', 'A treatment response was selected and assigned.').status, 'mitigating');
  assert.equal(normalizeEsgRiskTransition('assessed', 'accepted', 'The accountable owner reviewed and accepted the exposure.').status, 'accepted');
  assert.equal(normalizeEsgRiskTransition('mitigating', 'closed', 'The treatment outcome was reviewed before closure.').status, 'closed');
  assert.equal(normalizeEsgRiskTransition('accepted', 'closed', 'The accepted exposure ended and closure was reviewed.').status, 'closed');
  assert.throws(() => normalizeEsgRiskTransition('identified', 'closed', 'Skip the governed assessment.'), /cannot move/);
  assert.throws(() => normalizeEsgRiskTransition('assessed', 'closed', 'Skip the selected response.'), /cannot move/);
  assert.throws(() => normalizeEsgRiskTransition('closed', 'identified', 'Reopen without a governed process.'), /cannot move/);
  assert.throws(() => normalizeEsgRiskTransition('identified', 'assessed', 'short'), /10 and 2000/);
});

test('repository locks the exact workspace Risk and records immutable transition history', () => {
  const repository = readFileSync('src/repositories/esgRepo.ts', 'utf8');
  const start = repository.indexOf('export async function transitionEsgRisk');
  const end = repository.indexOf('export async function listEsgKpis', start);
  const transition = repository.slice(start, end);
  assert.match(transition, /WHERE workspace_id=\$1 AND id=\$2 FOR UPDATE/);
  assert.match(transition, /normalizeEsgRiskTransition/);
  assert.match(transition, /INSERT INTO esg_risk_events/);
  assert.match(transition, /await client\.query\('COMMIT'\)/);
});

test('Risk transition routes enforce canonical permissions and record reviewed activity', () => {
  const routes = readFileSync('src/routes/esg.ts', 'utf8');
  assert.match(routes, /router\.get\('\/risks\/:id\/history', requirePermission\('Risks', 'view'\)/);
  assert.match(routes, /req\.body\?\.status === 'accepted' \? 'approve' : 'edit'/);
  assert.match(routes, /router\.post\('\/risks\/:id\/transition', requireEsgRiskTransitionPermission/);
  assert.match(routes, /action: 'ESG risk status changed'/);
  assert.match(routes, /notes: String\(req\.body\?\.rationale \|\| ''\)/);
});

test('migration owns workspace-bound immutable ESG Risk decision history', () => {
  const migration = readFileSync('sql/migrations/20261203-esg-risk-lifecycle.sql', 'utf8');
  assert.match(migration, /CREATE TABLE IF NOT EXISTS esg_risk_events/);
  assert.match(migration, /FOREIGN KEY \(workspace_id, risk_id\)/);
  assert.match(migration, /ON DELETE RESTRICT/);
  assert.match(migration, /previous_status = 'assessed' AND new_status IN \('mitigating','accepted'\)/);
  assert.match(migration, /CHECK \(char_length\(btrim\(rationale\)\) BETWEEN 10 AND 2000\)/);
  assert.doesNotMatch(migration, /UPDATE\s+esg_risks/i);
});

test('browser provides acknowledgement-gated branching lifecycle review and recorded history', () => {
  const page = readFileSync('../frontend/src/pages/EsgManagement.tsx', 'utf8');
  assert.match(page, /assessed: \['mitigating', 'accepted'\]/);
  assert.match(page, /Review ESG Risk lifecycle change/);
  assert.match(page, /transitionEsgRiskRecord\(risk\.id, next, rationale\)/);
  assert.match(page, /riskAcknowledged/);
  assert.match(page, /fetchEsgRiskHistory\(risk\.id\)/);
  assert.match(page, /No lifecycle decision has been recorded yet/);
  assert.match(page, /No decision history is inferred/);
});
