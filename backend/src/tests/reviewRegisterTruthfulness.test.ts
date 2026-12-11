import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import test from 'node:test';

const root = path.resolve(__dirname, '../../..');
const read = (file: string) => readFile(path.join(root, file), 'utf8');

test('review register routes do not fabricate operational records', async () => {
  const [accessReview, applicationReview, workspaces, shell, dashboard, assurance, audit] = await Promise.all([
    read('frontend/src/pages/AccessReviewRegister.tsx'),
    read('frontend/src/pages/AppReviewRegister.tsx'),
    read('frontend/src/pages/WorkspacePages.tsx'),
    read('frontend/src/lib/platformShell.tsx'),
    read('frontend/src/pages/Dashboard.tsx'),
    read('frontend/src/pages/ContinuousAssurancePages.tsx'),
    read('frontend/src/pages/AuditReadiness.tsx'),
  ]);
  assert.match(accessReview, /<AccessReviewsPage/);
  assert.doesNotMatch(accessReview, /ACR-\d|console\.log/);
  assert.match(applicationReview, /\?type=application/);
  assert.match(applicationReview, /\/reviews/);
  assert.match(applicationReview, /No application assets recorded/);
  assert.match(applicationReview, /does not generate sample applications, owners, findings, or review outcomes/);
  assert.match(applicationReview, /const submitLock = useRef\(false\)/);
  assert.match(applicationReview, /const requestClose = \(\) => \{ if \(!submitting && !submitLock\.current\) onClose\(\); \};/);
  assert.match(applicationReview, /const canReview = hasPermission\('Controls', 'approve'\)/);
  assert.match(applicationReview, /if \(submitLock\.current \|\| !canReview \|\| !notes\.trim\(\) \|\| !allConfirmed\) return;/);
  assert.match(applicationReview, /submitLock\.current = true/);
  assert.match(applicationReview, /submitLock\.current = false/);
  assert.match(applicationReview, /onClose=\{requestClose\}[\s\S]*onClick=\{requestClose\} disabled=\{submitting\}/);
  assert.match(applicationReview, /<fieldset disabled=\{submitting \|\| !canReview\} aria-busy=\{submitting\} className="appReviewDialog"/);
  assert.match(applicationReview, /if \(!selected \|\| !canReview\) return;/);
  assert.match(applicationReview, /disabled=\{!canReview\} title=\{!canReview \? 'Completing application reviews requires Controls\.approve permission\.'/);
  assert.doesNotMatch(applicationReview, /APR-\d|console\.log/);
  assert.match(workspaces, /Access reviews and application asset reviews use persisted workspace records/);
  assert.match(workspaces, /Open Application Reviews/);
  assert.match(workspaces, /Automation', value: 'Provider-dependent'/);
  assert.match(workspaces, /External collection and monitoring require an authorised configured connector/);
  assert.match(workspaces, /Monitoring', value: 'Recorded'/);
  assert.match(workspaces, /Persisted assessments and incidents contribute to third-party posture/);
  assert.doesNotMatch(workspaces, /Evidence and control monitoring workflows are automated/);
  assert.doesNotMatch(workspaces, /Third-party posture is actively monitored/);
  assert.match(workspaces, /Signals', value: 'Recorded'/);
  assert.match(workspaces, /Review and prepare governed reporting from the active workspace/);
  assert.doesNotMatch(workspaces, /Signals', value: 'Live'/);
  assert.doesNotMatch(workspaces, /Export board snapshot/);
  assert.match(workspaces, /Board Readiness', value: 'Not assessed'/);
  assert.match(workspaces, /Regulatory Readiness', value: 'Not assessed'/);
  assert.match(workspaces, /Workspace Status', value: 'Available'/);
  assert.doesNotMatch(workspaces, /Workspace Status', value: '(?:Ready|Operational)'/);
  assert.doesNotMatch(workspaces, /(?:Treatment Flow|Awareness Ops|Board Readiness)', value: 'Active'/);
  assert.match(shell, /Periodic reviews for persisted application assets/);
  assert.match(shell, /Current recorded enterprise posture and operational overview/);
  assert.doesNotMatch(shell, /Real-time enterprise posture and operational overview/);
  assert.match(dashboard, /Current recorded enterprise posture and operational overview/);
  assert.doesNotMatch(dashboard, /Real-time enterprise posture and operational overview/);
  assert.match(assurance, /Recorded evidence freshness and collection posture/);
  assert.match(assurance, /Recorded assurance coverage by framework/);
  assert.doesNotMatch(assurance, /Evidence freshness and automated collection posture/);
  assert.doesNotMatch(assurance, /Continuous monitoring coverage by framework/);
  assert.match(assurance, /Recorded control assurance, evidence workflows, drift posture/);
  assert.doesNotMatch(assurance, /Live control monitoring/);
  assert.match(audit, /Active Control Monitors/);
  assert.match(audit, /Approved Evidence Jobs/);
  assert.doesNotMatch(audit, /Continuously Monitored Controls/);
  assert.doesNotMatch(audit, /Automated Evidence Available/);
});
