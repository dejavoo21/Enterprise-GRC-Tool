import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import test from 'node:test';

const read = (path: string) => readFileSync(resolve(process.cwd(), '..', path), 'utf8');

test('permission denials record and open an exact canonical permission', () => {
  const middleware = read('backend/src/middleware/permissionMiddleware.ts');
  const resolver = read('frontend/src/lib/activityTarget.ts');
  const page = read('frontend/src/pages/admin/AccessGovernanceViews.tsx');

  assert.match(middleware, /targetId: permissionKey \?\? null/);
  assert.match(middleware, /targetName: permissionKey \?\? null/);
  assert.match(middleware, /'permission_denied', `\$\{moduleName\}\.\$\{action\}`/);
  assert.match(middleware, /'sod_conflict_denied', `\$\{moduleName\}\.\$\{action\}`/);
  assert.match(middleware, /'delegated_permission_denied',key/);
  assert.match(resolver, /targetType === 'permission'[\s\S]*target\('admin-permissions', 'Open Permission', id \? `permission=\$\{id\}`/);
  assert.match(page, /requestedPermissionKey = searchParams\.get\('permission'\) \|\| ''/);
  assert.match(page, /constants\.PERMISSION_MODULES\.includes\(requestedPermissionModule\)/);
  assert.match(page, /constants\.PERMISSION_ACTIONS\.includes\(requestedPermissionAction\)/);
  assert.match(page, /permissionRef\.current\?\.focus\(\{ preventScroll: true \}\)/);
  assert.match(page, /recorded permission is unavailable or no longer part of the governed permission vocabulary/);
  assert.match(page, /clearRequestedPermission\(\); actions\.togglePermission/);
});

test('historical permission denials without a key still open the matrix generically', () => {
  const resolver = read('frontend/src/lib/activityTarget.ts');
  assert.match(resolver, /targetType === 'permission'[\s\S]*id \? `permission=\$\{id\}` : undefined/);
});
