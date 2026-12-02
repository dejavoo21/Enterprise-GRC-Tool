import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import test from 'node:test';

const read = (path: string) => readFileSync(resolve(process.cwd(), path), 'utf8');

test('global header has bounded responsive regions without page-level overflow', () => {
  const component = read('../frontend/src/components/TopBar.tsx');
  const styles = read('../frontend/src/components/TopBar.css');
  for (const className of ['lafloTopBar', 'lafloTopBarRow', 'lafloTopBarBrand', 'lafloTopBarLogo', 'lafloTopBarTitle', 'lafloTopBarCenter', 'lafloTopBarActions']) {
    assert.match(component, new RegExp(`className="${className}"`));
  }
  assert.match(styles, /max-width: 100vw/);
  assert.match(styles, /@media \(max-width: 1540px\)/);
  assert.match(styles, /@media \(max-width: 1240px\)/);
  assert.match(styles, /@media \(max-width: 760px\)/);
  assert.match(styles, /\.lafloTopBarCenter \{ overflow: hidden; \}/);
  assert.match(component, /className="lafloTopBarSearchButton"/);
  assert.match(component, /className="lafloTopBarSearchLabel"/);
  assert.match(component, /className="lafloTopBarWorkspaceSelect"/);
  assert.match(styles, /\.lafloTopBarSearchButton \{ width: 36px !important;/);
  assert.match(styles, /\.lafloTopBarSearchLabel \{ display: none; \}/);
  assert.match(styles, /\.lafloTopBarWorkspaceSelect \{ width: 44px !important;/);
  assert.doesNotMatch(styles, /display:\s*none[^}]*Select workspace/);
});
