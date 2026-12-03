import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const read = (path: string) => readFileSync(resolve(process.cwd(), path), 'utf8');

test('security activity links preserve exact incident and vulnerability targets', () => {
  const layout = read('../frontend/src/layouts/MainLayout.tsx');
  const ledger = read('../frontend/src/pages/ActivityLedger.tsx');
  assert.match(layout, /security_incident'[\s\S]*security_vulnerability'[\s\S]*recordType=/);
  assert.match(ledger, /entry\.targetType === 'security_incident' \|\| entry\.targetType === 'security_vulnerability'/);
  assert.match(ledger, /\/incidents[\s\S]*recordType=[\s\S]*record=/);
  assert.match(ledger, /Open Security Incident/);
  assert.match(ledger, /Open Security Vulnerability/);
});

test('incident workspace resolves only loaded current-workspace activity targets', () => {
  const page = read('../frontend/src/pages/IncidentManagement.tsx');
  assert.match(page, /requestedRecordType === 'security_incident' \|\| requestedRecordType === 'security_vulnerability'/);
  assert.match(page, /stateWorkspaceId !== currentWorkspace\.id/);
  assert.match(page, /state\.vulnerabilities\.find\(item => item\.id === requestedRecordId\)/);
  assert.match(page, /state\.incidents\.find\(item => item\.id === requestedRecordId\)/);
  assert.match(page, /record\.caseCategory === 'insider_risk' \? 'insider-risk' : 'incidents'/);
  assert.match(page, /data-activity-record=\{item\.id\}/);
  assert.match(page, /scrollIntoView\(\{ block: 'center' \}\)/);
  assert.match(page, /requested activity record is unavailable in the current workspace/);
  assert.match(page, /params\.delete\('recordType'\)/);
  assert.match(page, /params\.delete\('record'\)/);
});
