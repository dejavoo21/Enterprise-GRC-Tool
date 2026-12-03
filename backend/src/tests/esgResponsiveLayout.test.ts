import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import test from 'node:test';

const page = readFileSync(resolve(process.cwd(), '../frontend/src/pages/EsgManagement.tsx'), 'utf8');
const styles = readFileSync(resolve(process.cwd(), '../frontend/src/pages/EsgManagement.css'), 'utf8');

test('ESG paired panels use the responsive shared layout contract', () => {
  assert.equal((page.match(/className="esgPanelGrid/g) || []).length, 6);
  assert.doesNotMatch(page, /gridTemplateColumns: 'minmax\(0, 1\.1fr\) minmax\(340px, 0\.9fr\)'/);
  assert.doesNotMatch(page, /gridTemplateColumns: 'minmax\(0, 1fr\) minmax\(0, 1fr\)'/);
  assert.match(styles, /@media \(max-width: 760px\)[\s\S]*\.esgPanelGrid,[\s\S]*\.esgPanelGridWeighted[\s\S]*grid-template-columns: minmax\(0, 1fr\)/);
});

test('ESG score and coverage summaries wrap at compact widths', () => {
  assert.match(page, /className="esgScoreGrid"/);
  assert.match(page, /className="esgCoverageGrid"/);
  assert.match(styles, /@media \(max-width: 520px\)[\s\S]*\.esgScoreGrid,[\s\S]*\.esgCoverageGrid[\s\S]*repeat\(2, minmax\(0, 1fr\)\)/);
});
