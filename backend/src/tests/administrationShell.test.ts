import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import test from 'node:test';

const root = path.resolve(__dirname, '../../..');
const read = (file: string) => readFile(path.join(root, file), 'utf8');

test('legacy settings route retains the Administration workspace shell', async () => {
  const [app, shell] = await Promise.all([
    read('frontend/src/App.tsx'),
    read('frontend/src/lib/platformShell.tsx'),
  ]);

  assert.match(app, /case 'settings':\s*return <AdministrationWorkspace/);
  assert.match(shell, /activeKeyToWorkspaceId\.settings = 'administration'/);
});
