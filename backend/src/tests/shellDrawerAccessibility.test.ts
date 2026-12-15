import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { ModuleKind, ScriptTarget, transpileModule } from 'typescript';

type DrawerStateModule = {
  getShellDrawerState: (open: boolean) => {
    ariaHidden: boolean;
    hidden: boolean;
  };
};

const sourcePath = path.resolve(__dirname, '../../../frontend/src/lib/shellDrawerState.ts');
const output = transpileModule(readFileSync(sourcePath, 'utf8'), {
  compilerOptions: { module: ModuleKind.CommonJS, target: ScriptTarget.ES2022 },
}).outputText;
const loaded = { exports: {} as DrawerStateModule };
new Function('exports', 'module', output)(loaded.exports, loaded);

test('closed shell drawers are removed from accessibility and keyboard navigation', () => {
  assert.deepEqual(loaded.exports.getShellDrawerState(false), {
    ariaHidden: true,
    hidden: true,
  });
});

test('open shell drawers remain rendered and exposed to assistive technology', () => {
  assert.deepEqual(loaded.exports.getShellDrawerState(true), {
    ariaHidden: false,
    hidden: false,
  });
});

test('the shared shell applies both drawer interaction states to the aside', () => {
  const layout = readFileSync(path.resolve(__dirname, '../../../frontend/src/layouts/MainLayout.tsx'), 'utf8');
  assert.match(layout, /aria-hidden=\{drawerState\.ariaHidden\}/);
  assert.match(layout, /hidden=\{drawerState\.hidden\}/);
  assert.match(layout, /role="dialog"/);
  assert.match(layout, /aria-modal="true"/);
  assert.match(layout, /event\.key === 'Escape'/);
  assert.match(layout, /event\.key !== 'Tab'/);
  assert.match(layout, /previouslyFocused\?\.isConnected/);
  assert.match(layout, /data-drawer-initial-focus="true"/);
});
