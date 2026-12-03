import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import test from 'node:test';

const root = path.resolve(__dirname, '../../..');

test('governance document details use an accessible non-modal drawer', async () => {
  const page = await readFile(path.join(root, 'frontend/src/pages/GovernanceDocuments.tsx'), 'utf8');
  assert.match(page, /ref=\{drawerRef\}[\s\S]*role="dialog"[\s\S]*aria-modal="false"/);
  assert.match(page, /aria-label=\{`\$\{document\.title\} details`\}/);
  assert.match(page, /width: 'min\(520px, 100vw\)'/);
  assert.match(page, /event\.key === 'Escape' && !showLinkControlModal && !showLinkCourseModal/);
  assert.match(page, /aria-label="Close document details"/);
  assert.match(page, /previous instanceof HTMLElement && previous\.isConnected/);
});

test('governance document filters ignore stale responses', async () => {
  const page = await readFile(path.join(root, 'frontend/src/pages/GovernanceDocuments.tsx'), 'utf8');
  assert.match(page, /const documentRequestSequence = useRef\(0\)/);
  assert.match(page, /const sequence = \+\+documentRequestSequence\.current/);
  assert.match(page, /if \(sequence !== documentRequestSequence\.current \|\| workspaceId !== currentWorkspaceIdRef\.current\) return/);
  assert.match(page, /sequence === documentRequestSequence\.current && workspaceId === currentWorkspaceIdRef\.current\) setError/);
  assert.match(page, /sequence === documentRequestSequence\.current && workspaceId === currentWorkspaceIdRef\.current\) setLoading\(false\)/);
  assert.match(page, /return \(\) => \{ sequenceRef\.current\+\+; \}/);
});

test('pending attestation KPI matches the canonical lifecycle filter', async () => {
  const page = await readFile(path.join(root, 'frontend/src/pages/GovernanceDocuments.tsx'), 'utf8');
  assert.match(page, /pendingAttestation: documents\.filter\(d => d\.status === 'pending_attestation'\)\.length/);
  assert.doesNotMatch(page, /pendingAttestation:[^\n]*attestationRequired/);
  assert.match(page, /<option value="pending_attestation">Pending Attestation<\/option>/);
});

test('governance document relationships use authenticated requests and safe errors', async () => {
  const page = await readFile(path.join(root, 'frontend/src/pages/GovernanceDocuments.tsx'), 'utf8');
  assert.doesNotMatch(page, /await fetch\(`\$\{API_BASE\}\/links\/documents/);
  assert.match(page, /apiCall<ApiResponse<LinkedControl\[\]>>\(`\$\{API_BASE\}\/links\/documents/);
  assert.match(page, /apiCall<ApiResponse<LinkedTrainingCourse\[\]>>\(`\$\{API_BASE\}\/links\/documents/);
  assert.match(page, /relationshipErrorMessage\(err, 'Linked controls are unavailable\.'\)/);
  assert.match(page, /\/token\|unauthenticated\|unauthorized\|forbidden\/i/);
});

test('governance document relationship requests stay bound to their workspace and document', async () => {
  const page = await readFile(path.join(root, 'frontend/src/pages/GovernanceDocuments.tsx'), 'utf8');
  assert.match(page, /const relationLock = useRef\(false\)/);
  assert.match(page, /requestContextRef\.current = `\$\{currentWorkspace\?\.id \|\| ''\}:\$\{document\?\.id \|\| ''\}`/);
  assert.match(page, /const isCurrent = \(\) => active && requestContextRef\.current === requestContext/);
  assert.match(page, /setAllControls\(\[\]\)[\s\S]*setAllCourses\(\[\]\)[\s\S]*setShowLinkControlModal\(false\)[\s\S]*setShowLinkCourseModal\(false\)/);
  assert.match(page, /if \(result\.data && isCurrent\(\)\)/);
  assert.match(page, /if \(result\.data && requestContextRef\.current === requestContext\)/);
  assert.match(page, /const documentId = document\.id/);
  assert.match(page, /const capturedControlId = controlId/);
  assert.match(page, /const capturedCourseId = courseId/);
  assert.match(page, /if \(requestContextRef\.current !== requestContext\) return/);
  assert.match(page, /The control link was created; refresh document details before retrying\./);
  assert.match(page, /The training link was created; refresh document details before retrying\./);
});
