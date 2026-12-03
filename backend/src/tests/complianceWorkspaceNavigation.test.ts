import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const read = (path: string) => readFileSync(resolve(process.cwd(), path), 'utf8');

test('governance routes retain the Compliance workspace shell', () => {
  const shell = read('../frontend/src/lib/platformShell.tsx');
  const start = shell.indexOf("id: 'compliance'");
  const end = shell.indexOf("id: 'controls'", start);
  const compliance = start >= 0 && end > start ? shell.slice(start, end) : '';

  assert.ok(compliance.length > 0, 'Compliance workspace definition should exist');
  assert.match(compliance, /key: 'governance-documents'/);
  assert.match(compliance, /key: 'raci-matrix'/);
  assert.match(compliance, /key: 'soa'/);
});

test('governance routes continue to render canonical pages', () => {
  const app = read('../frontend/src/App.tsx');

  assert.match(app, /case 'governance-documents':[\s\S]*return <GovernanceDocuments \/>/);
  assert.match(app, /case 'raci-matrix':[\s\S]*return <GovernanceApplicability initialTab="raci" \/>/);
  assert.match(app, /case 'soa':[\s\S]*return <GovernanceApplicability initialTab="soa" \/>/);
});

test('canonical workspace routes cannot be reassigned by later shortcut links', () => {
  const shell = read('../frontend/src/lib/platformShell.tsx');

  assert.match(shell, /acc\[workspace\.routeKey\] = workspace\.id/);
  assert.match(shell, /acc\[item\.key\] \?\?= workspace\.id/);
  assert.doesNotMatch(shell, /acc\[item\.key\] = workspace\.id/);

  const executiveStart = shell.indexOf("id: 'executive'");
  const riskStart = shell.indexOf("id: 'risk'", executiveStart);
  const executive = executiveStart >= 0 && riskStart > executiveStart
    ? shell.slice(executiveStart, riskStart)
    : '';
  assert.match(executive, /key: 'reports'/);
});
