import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { migrationManifest } from '../scripts/migrationManifest.js';
import { normalizePrivacyFrameworkCode, normalizePrivacyFrameworkDecision, PrivacyFrameworkValidationError } from '../services/privacyFrameworkRules.js';

test('Privacy framework rules normalize canonical codes and enforce lifecycle transitions', () => {
  assert.equal(normalizePrivacyFrameworkCode('iso_27701'), 'ISO_27701');
  assert.throws(() => normalizePrivacyFrameworkCode(''), PrivacyFrameworkValidationError);
  assert.deepEqual(normalizePrivacyFrameworkDecision('planned', 'activate', 'Independent review completed.'), { action: 'activate', rationale: 'Independent review completed.', status: 'active' });
  assert.deepEqual(normalizePrivacyFrameworkDecision('active', 'retire', 'The framework is no longer applicable.'), { action: 'retire', rationale: 'The framework is no longer applicable.', status: 'retired' });
  assert.deepEqual(normalizePrivacyFrameworkDecision('retired', 'reactivate', 'Applicability has been independently reviewed.'), { action: 'reactivate', rationale: 'Applicability has been independently reviewed.', status: 'active' });
  assert.throws(() => normalizePrivacyFrameworkDecision('active', 'activate', 'Invalid repeated activation.'), PrivacyFrameworkValidationError);
  assert.throws(() => normalizePrivacyFrameworkDecision('planned', 'activate', 'short'), /between 10 and 1000/);
});

test('Privacy framework adoption uses the canonical catalog, workspace locks and independent approval', () => {
  const repository = readFileSync('src/repositories/privacyRepo.ts', 'utf8');
  const routes = readFileSync('src/routes/privacy.ts', 'utf8');
  const block = repository.slice(repository.indexOf('export async function listPrivacyFrameworkCatalog'), repository.indexOf('export async function recordPrivacyComplianceAssessment'));
  assert.match(block, /FROM frameworks WHERE is_privacy=TRUE ORDER BY name/);
  assert.match(block, /WHERE code=\$1 AND is_privacy=TRUE FOR SHARE/);
  assert.match(block, /pg_advisory_xact_lock\(hashtext\(\$1\)\)/);
  assert.match(block, /privacy-framework:\$\{workspaceId\}:\$\{code\}/);
  assert.match(block, /privacy_frameworks WHERE workspace_id=\$1 AND code=\$2 FOR UPDATE/);
  assert.match(block, /VALUES\(\$1,\$2,\$3,\$4,'planned',\$5\)/);
  assert.match(block, /if \(!current\.createdBy\)[\s\S]*recorded adopter provenance/);
  assert.match(block, /current\.createdBy === actor/);
  assert.match(block, /adopter cannot approve their own lifecycle decision/);
  assert.match(block, /INSERT INTO privacy_framework_lifecycle_events/);
  assert.match(block, /client\.query\('BEGIN'\)/);
  assert.match(block, /client\.query\('COMMIT'\)/);
  assert.match(block, /client\.query\('ROLLBACK'\)/);
  assert.match(routes, /framework-catalog', requirePermission\('Policies', 'view'\)/);
  assert.match(routes, /framework-adoptions', requirePermission\('Policies', 'edit'\)/);
  assert.match(routes, /framework-adoptions\/:id\/decision', requirePermission\('Policies', 'approve'\)/);
  assert.match(routes, /framework-adoptions\/:id\/history', requirePermission\('Policies', 'view'\)/);
  assert.match(routes, /targetType: 'privacy_framework'/);
});

test('Privacy framework UI is catalog driven, explicit and Activity Ledger navigable', () => {
  const page = readFileSync('../frontend/src/pages/PrivacyDataGovernance.tsx', 'utf8');
  const api = readFileSync('../frontend/src/lib/api.ts', 'utf8');
  const targets = readFileSync('../frontend/src/lib/activityTarget.ts', 'utf8');
  assert.match(api, /apiCall<\{ data: Array<\{ code: string; name: string; description: string \| null \}>; error: null \}>\(`\$\{API_BASE\}\/privacy\/framework-catalog`\)/);
  assert.match(page, /Select a canonical Privacy framework/);
  assert.match(page, /I confirm this is a proposed workspace adoption and not a certification claim/);
  assert.match(page, /Manage frameworks/);
  assert.match(page, /Activate/);
  assert.match(page, /Retire/);
  assert.match(page, /Reactivate/);
  assert.match(page, /privacy-activity-privacy_framework-\$\{framework\.id\}/);
  assert.match(page, /activityStyle\('privacy_framework', framework\.id\)/);
  assert.match(targets, /privacy_framework: 'Open Privacy Framework'/);
  assert.match(page, /framework\.createdBy === user\.id/);
  assert.match(page, /const decisionBlocked = missingAdopter \|\| isAdopter/);
  assert.match(page, /Lifecycle decision unavailable: adopter provenance not recorded/);
  assert.match(page, /Independent approval required/);
  assert.match(page, /disabled=\{decisionBlocked\}/);
});

test('Privacy framework migration is additive, workspace constrained and registered after assessments', () => {
  const migration = migrationManifest.find((item) => item.id === '20261211-privacy-framework-adoption');
  assert.ok(migration);
  assert.deepEqual(migration.dependsOn, ['20261211-privacy-compliance-assessments']);
  const sql = readFileSync(`sql/migrations/${migration.file}`, 'utf8');
  assert.match(sql, /privacy_framework_lifecycle_events/);
  assert.match(sql, /FOREIGN KEY \(workspace_id, privacy_framework_id\)/);
  assert.match(sql, /ON DELETE RESTRICT/);
  assert.match(sql, /CHECK \(status IN \('planned','active','retired'\)\) NOT VALID/);
  assert.match(sql, /created_by TEXT/);
  assert.match(sql, /approved_by TEXT/);
  assert.match(sql, /privacy_framework_lifecycle_transition_check/);
  assert.match(sql, /action = 'reactivate' AND from_status = 'retired' AND to_status = 'active'/);
  assert.doesNotMatch(sql, /DROP TABLE|DROP COLUMN|TRUNCATE/i);
});
