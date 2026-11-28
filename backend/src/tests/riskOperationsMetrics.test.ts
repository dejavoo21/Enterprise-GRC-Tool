import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
import test from 'node:test';

type TestIssue = {
  id: string;
  workspaceId: string;
  title: string;
  owner: string;
  status: string;
  priority: string;
  domain: string;
  sourceType: string;
  isOverdue: boolean;
  linkedControlIds: string[];
  linkedEvidenceIds: string[];
  linkedReviewTaskIds: string[];
  linkedTrainingAssignmentIds: string[];
  ciaImpacts: string[];
};

const deriveMetrics = (issues: TestIssue[], domainLimit?: number) => {
  const moduleUrl = pathToFileURL(resolve(process.cwd(), '../frontend/src/lib/riskOperationsMetrics.ts')).href;
  const script = `import { deriveRiskOperationsMetrics } from ${JSON.stringify(moduleUrl)}; console.log(JSON.stringify(deriveRiskOperationsMetrics(${JSON.stringify(issues)}, ${domainLimit ?? 8})));`;
  return JSON.parse(execFileSync(process.execPath, ['--import', 'tsx', '--eval', script], { encoding: 'utf8' })) as {
    liveIssues: TestIssue[];
    criticalCount: number;
    overdueCount: number;
    sourceCount: number;
    domains: Array<{ label: string; value: number }>;
    statuses: Array<{ label: string; value: number }>;
  };
};

const issue = (id: string, overrides: Partial<TestIssue> = {}): TestIssue => ({
  id,
  workspaceId: 'workspace-a',
  title: id,
  owner: 'Risk Office',
  status: 'Open',
  priority: 'Medium',
  domain: 'Risk',
  sourceType: 'Risk',
  isOverdue: false,
  linkedControlIds: [],
  linkedEvidenceIds: [],
  linkedReviewTaskIds: [],
  linkedTrainingAssignmentIds: [],
  ciaImpacts: [],
  ...overrides,
});

test('risk operations totals use one distinct live-action population', () => {
  const metrics = deriveMetrics([
    issue('open-critical', { priority: 'Critical', isOverdue: true, domain: 'Evidence' }),
    issue('open-critical', { priority: 'Low', domain: 'Duplicate must not count' }),
    issue('in-progress', { status: 'In Progress', sourceType: 'Treatment', domain: '' }),
    issue('completed', { status: 'Completed', priority: 'Critical', isOverdue: true, domain: 'Evidence' }),
    issue('resolved', { status: 'Resolved' }),
    issue('cancelled', { status: 'Cancelled' }),
  ]);

  assert.equal(metrics.liveIssues.length, 2);
  assert.equal(metrics.criticalCount, 1);
  assert.equal(metrics.overdueCount, 1);
  assert.equal(metrics.sourceCount, 2);
  assert.deepEqual(metrics.domains, [{ label: 'Evidence', value: 1 }, { label: 'Uncategorised', value: 1 }]);
  assert.equal(metrics.domains.reduce((sum, domain) => sum + domain.value, 0), metrics.liveIssues.length);
  assert.equal(metrics.statuses.reduce((sum, status) => sum + status.value, 0), metrics.liveIssues.length);
});

test('domain roll-up conserves totals and empty input remains zero', () => {
  const populated = deriveMetrics(
    Array.from({ length: 10 }, (_, index) => issue(`issue-${index}`, { domain: `Domain ${index}` })),
    4,
  );

  assert.equal(populated.domains.length, 4);
  assert.equal(populated.domains.at(-1)?.label, 'Other');
  assert.equal(populated.domains.reduce((sum, domain) => sum + domain.value, 0), 10);

  const empty = deriveMetrics([]);
  assert.equal(empty.liveIssues.length, 0);
  assert.deepEqual(empty.domains, []);
  assert.equal(empty.statuses.reduce((sum, status) => sum + status.value, 0), 0);
});
