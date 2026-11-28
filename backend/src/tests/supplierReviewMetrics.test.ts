import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import test from 'node:test';

type SupplierReview = { status: string; nextReviewDate?: string };

function evaluate(vendors: SupplierReview[], now: string): { count: number; flags: boolean[] } {
  const moduleUrl = pathToFileURL(resolve(process.cwd(), '../frontend/src/lib/supplierReviewMetrics.ts')).href;
  const script = `import { countOverdueSupplierReviews, isSupplierReviewOverdue } from ${JSON.stringify(moduleUrl)}; const vendors=${JSON.stringify(vendors)}; const now=new Date(${JSON.stringify(now)}); console.log(JSON.stringify({count:countOverdueSupplierReviews(vendors,now),flags:vendors.map(v=>isSupplierReviewOverdue(v,now))}));`;
  return JSON.parse(execFileSync(process.execPath, ['--import', 'tsx', '--eval', script], { encoding: 'utf8' })) as { count: number; flags: boolean[] };
}

test('supplier review dates use fixed UTC date boundaries', () => {
  const result = evaluate([
    { status: 'active', nextReviewDate: '2026-07-10' },
    { status: 'active', nextReviewDate: '2026-11-28' },
    { status: 'active', nextReviewDate: '2026-11-29' },
    { status: 'active' },
    { status: 'active', nextReviewDate: 'not-a-date' },
  ], '2026-11-28T23:30:00.000Z');

  assert.equal(result.count, 1);
  assert.deepEqual(result.flags, [true, false, false, false, false]);
});

test('terminal suppliers are excluded from overdue-review workload', () => {
  const result = evaluate([
    { status: 'offboarded', nextReviewDate: '2026-01-01' },
    { status: 'archived', nextReviewDate: '2026-01-01' },
    { status: 'suspended', nextReviewDate: '2026-01-01' },
    { status: 'pending_approval', nextReviewDate: '2026-01-01' },
  ], '2026-11-28T12:00:00.000Z');

  assert.equal(result.count, 2);
  assert.deepEqual(result.flags, [false, false, true, true]);
});
