import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import test from 'node:test';

const root = path.resolve(__dirname, '../../..');

test('control details use an accessible non-modal drawer', async () => {
  const panel = await readFile(path.join(root, 'frontend/src/components/ControlDetailPanel.tsx'), 'utf8');
  assert.match(panel, /ref=\{drawerRef\}[\s\S]*role="dialog"[\s\S]*aria-modal="false"/);
  assert.match(panel, /aria-label=\{`\$\{control\.title\} details`\}/);
  assert.match(panel, /width: 'min\(520px, 100vw\)'/);
  assert.match(panel, /event\.key === 'Escape' && !showLinkDocModal && !showLinkCourseModal/);
  assert.match(panel, /aria-label="Close control details"/);
  assert.match(panel, /previous instanceof HTMLElement && previous\.isConnected/);
  assert.match(panel, /className="controlDetailPanel"/);
  assert.match(panel, /\.controlDetailPanel :is\(button, a, input, select, textarea, summary, \[tabindex\]\):focus-visible/);
  assert.match(panel, /outline: 3px solid \$\{theme\.colors\.primary\} !important/);
});

test('control details use the authenticated workspace client and reject stale reads', async () => {
  const panel = await readFile(path.join(root, 'frontend/src/components/ControlDetailPanel.tsx'), 'utf8');
  assert.match(panel, /import \{ API_BASE, apiCall, fetchActivityLog \} from '\.\.\/lib\/api'/);
  assert.match(panel, /apiCall<\{ data: T; error: null \}>\(url, options\)/);
  assert.doesNotMatch(panel, /fetch\(/);
  assert.match(panel, /let active = true/);
  assert.match(panel, /requestContextRef\.current = `\$\{currentWorkspace\?\.id \|\| ''\}:\$\{control\?\.id \|\| ''\}`/);
  assert.match(panel, /const isCurrent = \(\) => active && requestContextRef\.current === requestContext/);
  assert.match(panel, /if \(isCurrent\(\)\) setLinkedDocuments\(nextDocuments\)/);
  assert.match(panel, /if \(isCurrent\(\)\) setLinkedCourses\(nextCourses\)/);
  assert.match(panel, /if \(requestContextRef\.current !== requestContext\) return/);
  assert.match(panel, /if \(requestContextRef\.current === requestContext\) setAllDocuments\(documents\)/);
  assert.match(panel, /if \(requestContextRef\.current === requestContext\) setAllCourses\(courses\)/);
  assert.match(panel, /return \(\) => \{ active = false; \}/);
});
