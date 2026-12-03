import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import test from 'node:test';

function typescriptFiles(directory: string): string[] {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const item = join(directory, entry.name);
    return entry.isDirectory() ? typescriptFiles(item) : entry.name.endsWith('.ts') ? [item] : [];
  });
}

test('all statically emitted activity targets are actionable or explicitly ledger-only', () => {
  const root = resolve(process.cwd(), '..');
  const emitterFiles = [
    ...typescriptFiles(join(root, 'backend', 'src', 'routes')),
    ...typescriptFiles(join(root, 'backend', 'src', 'middleware')),
  ];
  const emitted = new Set<string>();
  for (const file of emitterFiles) {
    const source = readFileSync(file, 'utf8');
    for (const match of source.matchAll(/(?:targetType|entityType)\s*:\s*['"]([^'"]+)['"]/g)) emitted.add(match[1]);
  }

  const resolver = readFileSync(join(root, 'frontend', 'src', 'lib', 'activityTarget.ts'), 'utf8');
  const actionable = new Set([...resolver.matchAll(/targetType === ['"]([^'"]+)['"]/g)].map((match) => match[1]));
  for (const labels of resolver.matchAll(/const \w+Labels:[\s\S]*?= \{([\s\S]*?)\};/g)) {
    for (const match of labels[1].matchAll(/^\s*([a-z0-9_]+):/gm)) actionable.add(match[1]);
  }

  const ledgerOnly = new Set(['session']);
  assert.deepEqual([...emitted].filter((type) => !actionable.has(type) && !ledgerOnly.has(type)).sort(), []);
  assert.deepEqual([...ledgerOnly].filter((type) => !emitted.has(type)).sort(), []);
});

test('ledger-only session activity does not claim an exact record target', () => {
  const root = resolve(process.cwd(), '..');
  const sources = [
    readFileSync(join(root, 'backend', 'src', 'middleware', 'authMiddleware.ts'), 'utf8'),
    readFileSync(join(root, 'backend', 'src', 'routes', 'auth.ts'), 'utf8'),
  ].join('\n');
  const sessionEvents = [...sources.matchAll(/\{[\s\S]{0,220}?targetType:\s*'session'[\s\S]{0,220}?\}/g)].map((match) => match[0]);
  assert.equal(sessionEvents.length, 5);
  for (const event of sessionEvents) assert.doesNotMatch(event, /targetId\s*:/);
});
