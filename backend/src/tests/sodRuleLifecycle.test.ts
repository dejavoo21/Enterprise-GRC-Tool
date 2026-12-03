import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import test from 'node:test';
import { validateSodRuleInput } from '../services/accessRoleRules.js';

const read = (path: string) => readFileSync(resolve(process.cwd(), path), 'utf8');
const validRule = {
  title: 'Risk author and approver',
  description: 'Separate risk creation from approval.',
  severity: 'high',
  rules: [{ module: 'Risks', action: 'create' }, { module: 'Risks', action: 'approve' }],
};

test('SoD rule input is bounded to canonical unique permission conditions', () => {
  assert.equal(validateSodRuleInput(validRule), null);
  assert.match(validateSodRuleInput({ ...validRule, severity: 'critical' }) || '', /high or medium/);
  assert.match(validateSodRuleInput({ ...validRule, rules: [validRule.rules[0]] }) || '', /2 to 10/);
  assert.match(validateSodRuleInput({ ...validRule, rules: [validRule.rules[0], validRule.rules[0]] }) || '', /unique/);
  assert.match(validateSodRuleInput({ ...validRule, rules: [{ module: 'Foreign', action: 'create' }, validRule.rules[1]] }) || '', /supported/);
  assert.match(validateSodRuleInput({ ...validRule, id: 'browser-selected' }) || '', /Only title/);
});

test('SoD lifecycle remains workspace-scoped, permission-guarded and audited', () => {
  const route = read('src/routes/adminAccessGovernance.ts');
  const repository = read('src/repositories/accessGovernanceRepo.ts');
  const service = read('src/services/accessGovernanceService.ts');
  assert.match(route, /router\.post\('\/sod-rules', requirePermission\('Users', 'create'\)/);
  assert.match(route, /router\.patch\('\/sod-rules\/:id', requirePermission\('Users', 'edit'\)/);
  assert.match(route, /validateSodRuleInput\(req\.body/);
  assert.match(route, /action: 'sod_rule_updated'/);
  assert.match(repository, /governance_sod_rules WHERE workspace_id = \$1/);
  assert.match(repository, /WHERE workspace_id = \$1 AND id = \$2/);
  assert.match(service, /repo\.listSodRules\(workspaceId\)/);
});

test('Permission Matrix owns the canonical rule register and activity target', () => {
  const store = read('../frontend/src/lib/accessGovernanceStore.ts');
  const page = read('../frontend/src/pages/admin/AccessGovernanceViews.tsx');
  const activity = read('../frontend/src/lib/activityTarget.ts');
  assert.match(store, /sodRules: result\.data\.sodRules/);
  assert.match(store, /'Resilience',[\s\S]*'Regulatory'/);
  assert.match(store, /async createSodRule/);
  assert.match(store, /async updateSodRule/);
  assert.match(page, /Segregation of Duties Rules/);
  assert.match(page, /requestedRuleId = searchParams\.get\('rule'\)/);
  assert.match(page, /The requested SoD rule is unavailable in this workspace/);
  assert.match(activity, /entry\.targetType === 'sod_rule'/);
  assert.match(activity, /`rule=\$\{id\}`/);
});
