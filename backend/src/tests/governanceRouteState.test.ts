import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { ModuleKind, ScriptTarget, transpileModule } from 'typescript';

type MutableRef<T> = { current: T };
type RouteStateModule = {
  claimGovernanceDeepLink: (openedDeepLink: MutableRef<string>, key: string) => boolean;
  clearGovernanceDeepLinkWhenAbsent: (selectionSequence: MutableRef<number>, openedDeepLink: MutableRef<string>, requestedRecordId: string) => boolean;
  invalidateGovernanceRouteSelection: (selectionSequence: MutableRef<number>, openedDeepLink: MutableRef<string>) => void;
  isCurrentGovernanceSelection: (request: number, selectionSequence: MutableRef<number>, workspaceId: string, currentWorkspaceId: MutableRef<string>) => boolean;
};

const sourcePath = path.resolve(__dirname, '../../../frontend/src/lib/governanceRouteState.ts');
const output = transpileModule(readFileSync(sourcePath, 'utf8'), {
  compilerOptions: { module: ModuleKind.CommonJS, target: ScriptTarget.ES2022 },
}).outputText;
const loaded = { exports: {} as RouteStateModule };
new Function('exports', 'module', output)(loaded.exports, loaded);
const {
  claimGovernanceDeepLink,
  clearGovernanceDeepLinkWhenAbsent,
  invalidateGovernanceRouteSelection,
  isCurrentGovernanceSelection,
} = loaded.exports;

test('route changes reject a delayed SoA selection response', async () => {
  const selectionSequence = { current: 0 };
  const openedDeepLink = { current: '' };
  const workspaceId = { current: 'workspace-a' };
  const request = ++selectionSequence.current;
  let resolve!: () => void;
  const response = new Promise<void>((done) => { resolve = done; });
  let applied = false;
  const completion = response.then(() => {
    applied = isCurrentGovernanceSelection(request, selectionSequence, 'workspace-a', workspaceId);
  });

  invalidateGovernanceRouteSelection(selectionSequence, openedDeepLink);
  resolve();
  await completion;

  assert.equal(applied, false);
});

test('the same SoA deep link can reopen after leaving and after back navigation', () => {
  const openedDeepLink = { current: '' };
  const selectionSequence = { current: 0 };
  const key = 'workspace-a:soa-1';

  assert.equal(claimGovernanceDeepLink(openedDeepLink, key), true);
  assert.equal(claimGovernanceDeepLink(openedDeepLink, key), false);

  invalidateGovernanceRouteSelection(selectionSequence, openedDeepLink);
  assert.equal(claimGovernanceDeepLink(openedDeepLink, key), true);

  assert.equal(clearGovernanceDeepLinkWhenAbsent(selectionSequence, openedDeepLink, ''), true);
  assert.equal(claimGovernanceDeepLink(openedDeepLink, key), true);
});

test('same-route back removal rejects a delayed SoA detail response', async () => {
  const selectionSequence = { current: 0 };
  const openedDeepLink = { current: 'workspace-a:soa-1' };
  const workspaceId = { current: 'workspace-a' };
  const request = ++selectionSequence.current;
  let resolve!: () => void;
  const response = new Promise<void>((done) => { resolve = done; });
  let applied = false;
  const completion = response.then(() => {
    applied = isCurrentGovernanceSelection(request, selectionSequence, 'workspace-a', workspaceId);
  });

  assert.equal(clearGovernanceDeepLinkWhenAbsent(selectionSequence, openedDeepLink, ''), true);
  assert.equal(openedDeepLink.current, '');
  resolve();
  await completion;

  assert.equal(applied, false);
});

test('an active SoA query does not invalidate explicit selection state', () => {
  const selectionSequence = { current: 4 };
  const openedDeepLink = { current: 'workspace-a:soa-1' };

  assert.equal(clearGovernanceDeepLinkWhenAbsent(selectionSequence, openedDeepLink, 'soa-1'), false);
  assert.equal(selectionSequence.current, 4);
  assert.equal(openedDeepLink.current, 'workspace-a:soa-1');
});
