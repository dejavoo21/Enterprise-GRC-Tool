import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import test from 'node:test';
import { pool } from '../db.js';
import { buildSummary, submitWorkpaperForReview } from '../repositories/auditManagementRepo.js';
import type { AuditEvidenceRequestRecord, AuditTestRecord } from '../types/auditManagement.js';

const read = (path: string) => readFileSync(resolve(process.cwd(), path), 'utf8');
const repository = read('src/repositories/auditManagementRepo.ts');
const routes = read('src/routes/audit-readiness.ts');
const migration = read('sql/migrations/20261216-audit-review-integrity.sql');
const page = read('../frontend/src/pages/AuditReadiness.tsx');
const modal = read('../frontend/src/components/AuditEntryModal.tsx');

const testRecord = (overrides: Partial<AuditTestRecord>): AuditTestRecord => ({
  id: 'test', workspaceId: 'workspace', engagementId: 'engagement', controlTested: 'Control', controlId: 'control', controlTitle: 'Control', controlOwner: 'Owner', testObjective: 'Objective', testProcedure: 'Procedure', testMethod: 'inspection', samplingApproach: 'Sample', sampleReference: null, auditorUserId: 'auditor', executedByUserId: 'executor', completedAt: '2026-12-16T00:00:00.000Z', conclusion: 'Recorded conclusion', testingResult: 'pass', evidence: ['evidence'], reviewer: 'reviewer', reviewStatus: 'approved', reviewRationale: 'Independent review completed.', reviewDate: '2026-12-16T00:00:00.000Z', notes: 'Notes', createdAt: '2026-12-16T00:00:00.000Z', updatedAt: '2026-12-16T00:00:00.000Z', ...overrides,
});

test('command-center assurance uses only independently approved governed tests', () => {
  const tests = [
    testRecord({ id: 'approved-pass' }),
    testRecord({ id: 'approved-fail', testingResult: 'fail' }),
    testRecord({ id: 'submitted-pass', reviewStatus: 'in_review', reviewer: null }),
    testRecord({ id: 'rejected-pass', reviewStatus: 'rejected' }),
    testRecord({ id: 'legacy-pass', controlId: null, auditorUserId: null, executedByUserId: null, reviewer: null }),
    testRecord({ id: 'legacy-approved-pass', reviewStatus: 'approved', executedByUserId: null, reviewer: null }),
    testRecord({ id: 'self-approved-pass', reviewStatus: 'approved', executedByUserId: 'same-user', reviewer: 'same-user' }),
  ];
  const result = buildSummary([], [], tests, [] as AuditEvidenceRequestRecord[]);
  assert.equal(result.auditReadiness, 50);
  assert.equal(result.controlCoverage, 50);
  assert.equal(result.approvedTests, 2);
  assert.equal(result.awaitingReviewTests, 2);
  assert.equal(result.legacyTests, 3);
});

test('governed transitions write ledger entries before commit and roll back on failure', () => {
  for (const name of ['submitWorkpaperForReview', 'decideWorkpaperReview', 'submitAuditTestForReview', 'decideAuditTestReview', 'submitEvidenceRequest', 'decideEvidenceRequest']) {
    const start = repository.indexOf(`export async function ${name}`);
    const end = repository.indexOf('export async function', start + 30);
    const operation = repository.slice(start, end < 0 ? undefined : end);
    assert.match(operation, /recordActivityInTransaction\(client/);
    assert.ok(operation.indexOf('recordActivityInTransaction(client') < operation.indexOf("client.query('COMMIT')"));
    assert.match(operation, /client\.query\('ROLLBACK'\)/);
  }
  assert.doesNotMatch(routes, /await recordActivity\(buildActivityFromRequest\(req,\{action:'audit\.(workpaper|test|evidence)_/);
});

test('ledger insertion failure rolls back the governed workpaper transition', async () => {
  const queries: string[] = [];
  const originalConnect = pool.connect.bind(pool);
  const workpaper = {
    id: 'workpaper-1', workspace_id: 'workspace-1', engagement_id: 'engagement-1', title: 'Test workpaper',
    testing_procedures: [], sampling_notes: 'Sample', evidence_collection: [], notes: 'Notes', observations: [],
    attachments: [], reviewer_signoff: 'legacy-signoff', created_by_user_id: 'creator-1', review_status: 'draft',
    submitted_by_user_id: null, submitted_at: null, reviewed_by_user_id: null, reviewed_at: null,
    review_rationale: null, version_tag: 'v1', created_at: '2026-12-16T00:00:00.000Z', updated_at: '2026-12-16T00:00:00.000Z',
  };
  const client = {
    query: async (sql: string) => {
      queries.push(sql);
      if (sql.includes('enterprise_activity_ledger')) throw new Error('ledger unavailable');
      if (sql.startsWith('SELECT * FROM audit_workpapers')) return { rows: [workpaper] };
      if (sql.startsWith('UPDATE audit_workpapers')) return { rows: [{ ...workpaper, review_status: 'in_review' }] };
      return { rows: [] };
    },
    release: () => undefined,
  };
  (pool as unknown as { connect: () => Promise<typeof client> }).connect = async () => client;
  try {
    await assert.rejects(
      submitWorkpaperForReview('workspace-1', 'workpaper-1', 'submitter-1', 'Substantive submission rationale.', {
        workspaceId: 'workspace-1', actorUserId: 'submitter-1', actorName: 'submitter@example.com',
        action: 'audit.workpaper_submitted', category: 'audit', targetType: 'audit_workpaper', targetId: 'workpaper-1',
      }),
      /ledger unavailable/,
    );
    assert.equal(queries.at(-1), 'ROLLBACK');
    assert.equal(queries.filter((sql) => sql === 'COMMIT').length, 0);
    assert.equal(workpaper.reviewer_signoff, 'legacy-signoff');
  } finally {
    (pool as unknown as { connect: typeof originalConnect }).connect = originalConnect;
  }
});

test('submission history preserves reconstructable fieldwork and Evidence snapshots', () => {
  assert.match(migration, /conclusion_snapshot TEXT/);
  assert.match(migration, /evidence_ids_snapshot TEXT\[\]/);
  assert.match(migration, /evidence_ids_snapshot IS NOT NULL AND\s+cardinality\(evidence_ids_snapshot\) > 0/);
  assert.match(migration, /Existing events remain unchanged/);
  assert.match(repository, /input\.conclusion,evidenceIds/);
  assert.match(repository, /rationale,evidenceIds/);
});

test('transactional audit activity preserves human-readable target names', () => {
  assert.match(repository, /targetName:updated\.title/);
  assert.match(repository, /targetName:updated\.control_title\|\|updated\.control_tested/);
  assert.match(repository, /targetName:updated\.request_title/);
});

test('legacy records fail closed and fieldwork intake requires canonical Evidence', () => {
  assert.match(repository, /assertWorkpaperSubmission\(current\.review_status,current\.created_by_user_id\)/);
  assert.doesNotMatch(repository, /reviewer_signoff=NULL,updated_at=NOW\(\).*submitWorkpaperForReview/);
  assert.match(repository, /Governed Audit Evidence request adoption/);
  assert.match(modal, /kind!=='test'\|\|Boolean\(testControlId\)&&testEvidence\.length>0/);
  assert.match(page, /independently approved denominator/);
});
