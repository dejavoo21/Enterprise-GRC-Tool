import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const read = (path: string) => readFileSync(resolve(process.cwd(), path), 'utf8');

test('activity resolver preserves exact Risk Intelligence signal targets', () => {
  const resolver = read('../frontend/src/lib/activityTarget.ts');
  for (const [type, label] of [['kri','KRI'],['loss_event','Loss Event'],['near_miss','Near Miss'],['emerging_risk','Emerging Risk']]) {
    assert.match(resolver, new RegExp(`entry\\.targetType === '${type}'[\\s\\S]*Open ${label}[\\s\\S]*signalType=${type}&signal=`));
  }
});

test('Risk Intelligence resolves requested signals from guarded workspace state', () => {
  const page = read('../frontend/src/pages/RiskIntelligenceWorkspace.tsx');
  const risks = read('../frontend/src/pages/Risks.tsx');
  assert.match(risks, /activeTab === 'intelligence'[\s\S]*searchParams\.get\('signalType'\)[\s\S]*searchParams\.get\('signal'\)/);
  assert.match(page, /requestedSignalType==='kri'[\s\S]*state\.kris\.find/);
  assert.match(page, /requestedSignalType==='loss_event'[\s\S]*state\.lossEvents\.find/);
  assert.match(page, /requestedSignalType==='near_miss'[\s\S]*state\.nearMisses\.find/);
  assert.match(page, /requestedSignalType==='emerging_risk'[\s\S]*state\.emergingRisks\.find/);
  assert.match(page, /requested record is not available in this workspace/);
  assert.match(page, /next\.delete\('signal'\);next\.delete\('signalType'\)/);
});

test('activity resolver preserves exact Risk Intelligence configuration targets', () => {
  const resolver = read('../frontend/src/lib/activityTarget.ts');
  for (const [type, label] of [['risk_tolerance_profile','Risk Tolerance Profile'],['risk_capacity_profile','Risk Capacity Profile'],['risk_quantification_weights','Risk Weight Model']]) {
    assert.match(resolver, new RegExp(`entry\\.targetType === '${type}'[\\s\\S]*Open ${label}[\\s\\S]*configType=${type}&config=`));
  }
});

test('Risk Intelligence resolves configuration activity from guarded workspace state', () => {
  const page = read('../frontend/src/pages/RiskIntelligenceWorkspace.tsx');
  const risks = read('../frontend/src/pages/Risks.tsx');
  assert.match(risks, /searchParams\.get\('configType'\)[\s\S]*searchParams\.get\('config'\)/);
  assert.match(page, /requestedConfigType==='risk_tolerance_profile'[\s\S]*state\.toleranceProfiles\.find/);
  assert.match(page, /requestedConfigType==='risk_capacity_profile'[\s\S]*state\.capacities\.find/);
  assert.match(page, /requestedConfigType==='risk_quantification_weights'[\s\S]*state\.weights\.id===requestedConfigId/);
  assert.match(page, /requested Risk Intelligence configuration is not available in this workspace/);
  assert.match(page, /next\.delete\('config'\);next\.delete\('configType'\)/);
  assert.match(page, /ref=\{toleranceRef\}[\s\S]*ref=\{capacityRef\}/);
  assert.match(page, /clearConfigIntent\(\);onTightenTolerance\(profile\)/);
  assert.match(page, /clearConfigIntent\(\);onRebalanceWeights\(\)/);
});
