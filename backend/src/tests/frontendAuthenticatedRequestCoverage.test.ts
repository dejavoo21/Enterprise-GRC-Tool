import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import test from 'node:test';

function sourceFiles(directory: string): string[] {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) return sourceFiles(path);
    return /\.tsx?$/.test(entry.name) ? [path] : [];
  });
}

test('business-module frontend requests cannot bypass the authenticated API client', () => {
  const frontendRoot = resolve(process.cwd(), '..', 'frontend', 'src');
  const reviewedRawFetchFiles = new Set([
    'components/StepUpVerificationModal.tsx',
    'context/AuthContext.tsx',
    'pages/AcceptInvite.tsx',
    'pages/AdminSecuritySettings.tsx',
  ]);
  const requestRoots = ['components', 'context', 'pages'].flatMap((directory) => sourceFiles(join(frontendRoot, directory)));
  const rawFetchFiles = requestRoots
    .filter((file) => /\bfetch\s*\(/.test(readFileSync(file, 'utf8')))
    .map((file) => relative(frontendRoot, file).replaceAll('\\', '/'))
    .sort();

  assert.deepEqual(rawFetchFiles, [...reviewedRawFetchFiles].sort());
  for (const file of rawFetchFiles) {
    const source = readFileSync(join(frontendRoot, file), 'utf8');
    const rawFetchCount = (source.match(/\bfetch\s*\(/g) || []).length;
    const reviewedAuthFetchCount = (source.match(/fetch\s*\(\s*`\$\{API_BASE\}\/api\/v1\/auth\//g) || []).length;
    assert.equal(reviewedAuthFetchCount, rawFetchCount, `${file} contains a raw request outside the reviewed authentication endpoints`);
  }
});
