import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { migrationManifest } from '../scripts/migrationManifest.js';
import { normalizePrivacyComplianceAssessment, PrivacyComplianceValidationError } from '../services/privacyComplianceRules.js';

const valid = {
  frameworkCode: 'iso 27701', score: 82, targetScore: 80, gapCount: 0,
  evidenceCoveragePercent: 75, riskExposureScore: 20, controlCoveragePercent: 88, readinessPercent: 84,
  rationale: 'Reviewed against the recorded control and evidence scope.', evidence: ['EVD-001'],
};

test('privacy compliance assessment normalizes reviewed facts and derives status', () => {
  const reviewed = normalizePrivacyComplianceAssessment(valid);
  assert.equal(reviewed.frameworkCode, 'ISO_27701');
  assert.equal(reviewed.status, 'healthy');
  assert.deepEqual(reviewed.evidence, ['EVD-001']);
  assert.equal(normalizePrivacyComplianceAssessment({ ...valid, score: 40, targetScore: 80, gapCount: 3 }).status, 'critical');
  assert.equal(normalizePrivacyComplianceAssessment({ ...valid, score: 75, targetScore: 80, gapCount: 1 }).status, 'watch');
});

test('privacy compliance assessment rejects caller status and unsupported evidence', () => {
  assert.throws(() => normalizePrivacyComplianceAssessment({ ...valid, score: 101 }), PrivacyComplianceValidationError);
  assert.throws(() => normalizePrivacyComplianceAssessment({ ...valid, gapCount: -1 }), /Gap count/);
  assert.throws(() => normalizePrivacyComplianceAssessment({ ...valid, evidence: [] }), /between 1 and 20/);
  assert.throws(() => normalizePrivacyComplianceAssessment({ ...valid, rationale: 'short' }), /between 10 and 2000/);
});

test('privacy compliance persistence is workspace locked, permission governed and auditable', () => {
  const repository = readFileSync('src/repositories/privacyRepo.ts', 'utf8');
  const routes = readFileSync('src/routes/privacy.ts', 'utf8');
  const block = repository.slice(repository.indexOf('export async function recordPrivacyComplianceAssessment'), repository.indexOf('export async function createPrivacyAuditRecord'));
  assert.match(block, /normalizePrivacyComplianceAssessment\(input\)/);
  assert.match(block, /privacy_frameworks[\s\S]*workspace_id=\$1 AND code=\$2 AND status='active'[\s\S]*FOR SHARE/);
  assert.match(block, /frameworkName = String\(frameworkResult\.rows\[0\]\.name\)/);
  assert.match(block, /SELECT id,review_status FROM evidence WHERE workspace_id=\$1 AND id::text=ANY\(\$2::text\[\]\) FOR SHARE/);
  assert.match(block, /item\.review_status !== 'approved'/);
  assert.match(block, /Assessment evidence must be approved and available in this workspace/);
  assert.match(block, /workspace_id=\$1 AND framework_code=\$2 FOR UPDATE/);
  assert.match(block, /pg_advisory_xact_lock\(hashtext\(\$1\)\)/);
  assert.match(block, /const persistedId = String\(result\.rows\[0\]\.id\)/);
  assert.match(block, /INSERT INTO privacy_compliance_assessment_events/);
  assert.match(block, /client\.query\('BEGIN'\)/);
  assert.match(block, /client\.query\('COMMIT'\)/);
  assert.match(block, /client\.query\('ROLLBACK'\)/);
  assert.match(routes, /compliance-programs\/assess', requirePermission\('Reports', 'edit'\), requirePermission\('Evidence', 'view'\)/);
  assert.match(routes, /compliance-programs\/:id\/history', requirePermission\('Reports', 'view'\), requirePermission\('Evidence', 'view'\)/);
  assert.match(routes, /does not independently certify compliance/);
});

test('privacy compliance assessment migration is additive and workspace constrained', () => {
  const migration = migrationManifest.find((item) => item.id === '20261211-privacy-compliance-assessments');
  assert.ok(migration);
  assert.deepEqual(migration.dependsOn, ['20261211-privacy-consent-decisions']);
  const sql = readFileSync(`sql/migrations/${migration.file}`, 'utf8');
  assert.match(sql, /privacy_compliance_assessment_events/);
  assert.match(sql, /FOREIGN KEY \(workspace_id, compliance_program_id\)/);
  assert.match(sql, /ON DELETE RESTRICT/);
  assert.match(sql, /jsonb_array_length\(evidence\) BETWEEN 1 AND 20/);
  assert.doesNotMatch(sql, /prior_score[^\n]+CHECK/);
  assert.doesNotMatch(sql, /DROP TABLE|DROP COLUMN|TRUNCATE/i);
});

test('privacy compliance activity opens the exact current-workspace assessment', () => {
  const page = readFileSync('../frontend/src/pages/PrivacyDataGovernance.tsx', 'utf8');
  const targets = readFileSync('../frontend/src/lib/activityTarget.ts', 'utf8');
  assert.match(targets, /privacy_compliance_program: 'Open Privacy Compliance Assessment'/);
  assert.match(page, /type === 'privacy_compliance_program'.*state\.compliancePrograms/);
  assert.match(page, /privacy-activity-privacy_compliance_program-\$\{item\.id\}/);
  assert.match(page, /activityStyle\('privacy_compliance_program', item\.id\)/);
  assert.match(page, /Only active frameworks registered in this workspace can be assessed/);
  assert.match(page, /state\?\.frameworks\.filter\(\(item\) => item\.status === 'active'\)/);
  assert.match(page, /EvidenceMetadataSelector value=\{complianceEvidence\}[^>]+approvedOnly/);
  assert.match(page, /navigate\(`\/evidence\?record=\$\{encodeURIComponent\(evidenceId\)\}`\)/);
});
