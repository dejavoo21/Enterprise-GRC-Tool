import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import test from 'node:test';

const read = (path: string) => readFileSync(resolve(process.cwd(), path), 'utf8');

test('executive dashboards cannot import a fabricated workspace seed', () => {
  const seedPath = resolve(process.cwd(), '../frontend/src/services/dashboard/executiveDashboardSeed.ts');
  const dashboard = read('../frontend/src/pages/Dashboard.tsx');

  assert.equal(existsSync(seedPath), false);
  assert.doesNotMatch(dashboard, /executiveDashboardSeed|buildExecutiveDashboardSeed|mergeWithExecutiveSeed/);
});

test('executive dashboard source does not backfill absent live values with seed helpers', () => {
  const dashboard = read('../frontend/src/pages/Dashboard.tsx');

  assert.doesNotMatch(dashboard, /fallbackScalar|fallbackText|shouldUseExecutiveSeedWorkspace/);
  assert.doesNotMatch(dashboard, /Seeded executive evidence artifact|Seeded vendor review posture/);
});

test('executive dashboard does not request an unused Data Protection overview', () => {
  const dashboard = read('../frontend/src/pages/Dashboard.tsx');

  assert.doesNotMatch(dashboard, /DataProtectionOverview/);
  assert.doesNotMatch(dashboard, /\/api\/v1\/reports\/data-protection\/overview/);
  assert.doesNotMatch(dashboard, /'Data protection'/);
});

test('executive analytics do not manufacture historical score or severity trends', () => {
  const dashboard = read('../frontend/src/pages/Dashboard.tsx');
  const metrics = read('../frontend/src/services/dashboard/dashboardMetrics.ts');

  assert.doesNotMatch(dashboard, /buildScoreTrend|buildFlatTrend|buildComplianceCoverageTrend/);
  assert.doesNotMatch(dashboard, /buildSeverityCountTrend|buildKpiSparklineSeries/);
  assert.match(dashboard, /const complianceTrendPoints = useMemo<TrendPoint\[\]>\(\(\) => \[\], \[\]\)/);
  assert.match(dashboard, /const auditTrendPoints = useMemo<TrendPoint\[\]>\(\(\) => \[\], \[\]\)/);
  assert.match(dashboard, /points: buildMonthlySeries\([\s\S]*risk\.updatedAt \|\| risk\.createdAt/);
  assert.match(dashboard, /title="Risk Record Activity"/);
  assert.match(dashboard, /Records updated each month, grouped by current severity/);
  assert.match(dashboard, /Twelve month risk record update activity by current severity/);
  assert.doesNotMatch(dashboard, /title="Risk Trend"/);
  assert.match(dashboard, /title="Evidence Record Activity"/);
  assert.match(dashboard, /Records collected or last reviewed each month/);
  assert.match(dashboard, /Twelve month evidence record activity by collection or latest review date/);
  assert.doesNotMatch(dashboard, /title="Evidence Trend"/);
  assert.match(dashboard, /Supplier reviews overdue[\s\S]*overdueSupplierReviews/);
  assert.doesNotMatch(dashboard, /Assessments overdue[\s\S]*highRiskVendors/);
  assert.match(metrics, /label: 'High-risk vendors changed'/);
  assert.doesNotMatch(metrics, /label: 'Vendor assessment overdue'/);
  assert.match(dashboard, /Governance documents tracked[\s\S]*governanceDocuments\.length/);
  assert.match(dashboard, /Regulatory changes pending review[\s\S]*pendingReviews/);
  assert.match(dashboard, /Regulatory actions overdue[\s\S]*overdueActions/);
  assert.doesNotMatch(dashboard, /Documents due for review[\s\S]*governanceDocuments\.length/);
  assert.doesNotMatch(dashboard, /Policy updates[\s\S]*pendingReviews/);
  assert.doesNotMatch(dashboard, /Control updates[\s\S]*overdueActions/);
  assert.match(dashboard, /const auditAverage = scopedAuditSummary\.length[\s\S]*: null/);
  assert.match(dashboard, /audit: auditAverage === null \? undefined/);
  assert.match(dashboard, /value: auditAverage === null \? 'Not assessed'/);
  assert.match(metrics, /auditAverage: number \| null/);
  assert.match(metrics, /auditAverage === null \? \[\] : \[auditAverage\]/);
  assert.match(read('..\/frontend\/src\/services\/grcEngine\/riskEngine\.ts'), /auditScore = context\.audit\?\.readinessScore == null \? null/);
  assert.doesNotMatch(read('..\/frontend\/src\/services\/grcEngine\/riskEngine\.ts'), /readinessScore \?\? 70/);
  assert.match(dashboard, /return points\.some\(\(point\) => point\.value > 0\) \? points : \[\]/);
});

test('executive analytics do not infer forecasts, readiness, or momentum from current values', () => {
  const dashboard = read('../frontend/src/pages/Dashboard.tsx');

  assert.doesNotMatch(dashboard, /effectiveForecasts|predictedRiskExposure|complianceForecast|auditReadinessForecast|vendorForecast/);
  assert.doesNotMatch(dashboard, /effectiveReporting|committeeReadiness|count:\s*4/);
  assert.doesNotMatch(dashboard, /Readiness improved|Audit readiness improved|increased \$\{Math\.max/);
  assert.match(dashboard, /forecastValue:\s*null/g);
  assert.match(dashboard, /No recorded forecast model output/);
  assert.match(dashboard, /recordedBoardPackStatus/);
  assert.match(dashboard, /generated reports await attestation/);
  assert.match(dashboard, /trend:\s*'Current snapshot'/);
});

test('executive health trend requires a recorded prior snapshot', () => {
  const dashboard = read('../frontend/src/pages/Dashboard.tsx');

  assert.match(dashboard, /const enterpriseTrendLabel = enterpriseRiskScore === null \|\| previousSnapshot === null[\s\S]*\? 'No trend'[\s\S]*enterprisePosture\.trend > 0[\s\S]*\? 'Improving'[\s\S]*enterprisePosture\.trend < 0[\s\S]*\? 'Under watch'[\s\S]*: 'Stable'/);
  assert.equal((dashboard.match(/trend=\{enterpriseTrendLabel\}/g) || []).length, 2);
  assert.doesNotMatch(dashboard, /enterprisePosture\.trend >= 0 \? 'Improving'/);
});

test('enterprise posture excludes absent audit readiness but retains recorded zero', async () => {
  const moduleUrl = pathToFileURL(resolve(process.cwd(), '../frontend/src/services/grcEngine/riskEngine.ts')).href;
  const { createEnterpriseRiskPosture } = await import(moduleUrl);
  const absent = createEnterpriseRiskPosture({ risks: [] });
  const recordedZero = createEnterpriseRiskPosture({ risks: [], audit: { readinessScore: 0 } });
  const recordedFull = createEnterpriseRiskPosture({ risks: [], audit: { readinessScore: 100 } });

  assert.ok(recordedZero.enterpriseScore < absent.enterpriseScore);
  assert.ok(recordedFull.enterpriseScore > absent.enterpriseScore);
});

test('vendor exposure remains unassessed until supplier records exist', async () => {
  const moduleUrl = pathToFileURL(resolve(process.cwd(), '../frontend/src/lib/vendorExposureMetrics.ts')).href;
  const { calculateVendorExposureScore } = await import(moduleUrl);

  assert.equal(calculateVendorExposureScore([]), null);
  assert.equal(calculateVendorExposureScore([{ riskTier: 'low' }]), 100);
  assert.equal(calculateVendorExposureScore([{ riskTier: 'critical' }]), 65);

  const dashboard = read('../frontend/src/pages/Dashboard.tsx');
  const metrics = read('../frontend/src/services/dashboard/dashboardMetrics.ts');
  assert.match(dashboard, /vendorExposureScore === null \? \[\] : \[\{ value: vendorExposureScore/);
  assert.match(dashboard, /value: vendorExposureScore === null \? 'Not assessed'/);
  assert.match(dashboard, /currentValue: vendorExposureScore === null \? null/);
  assert.match(dashboard, /value: suppliersUnavailable \? 'Supplier data unavailable' : executiveData\.vendors\.length === 0 \? 'Vendor posture not assessed'/);
  assert.match(metrics, /vendorExposure: 'Not assessed' \| 'Low' \| 'Medium' \| 'High'/);
});

test('compliance coverage remains unassessed without recorded inputs', async () => {
  const moduleUrl = pathToFileURL(resolve(process.cwd(), '../frontend/src/lib/complianceCoverageMetrics.ts')).href;
  const { calculateComplianceCoverage } = await import(moduleUrl);

  assert.equal(calculateComplianceCoverage({
    controlsCoverage: null,
    evidenceCoverage: null,
    auditAverage: null,
    frameworkRiskCoverage: null,
    evidenceFreshness: null,
  }), null);
  assert.equal(calculateComplianceCoverage({
    controlsCoverage: 0,
    evidenceCoverage: 0,
    auditAverage: null,
    frameworkRiskCoverage: null,
    evidenceFreshness: null,
  }), 0);
  assert.equal(calculateComplianceCoverage({
    controlsCoverage: 80,
    evidenceCoverage: 60,
    auditAverage: 70,
    frameworkRiskCoverage: null,
    evidenceFreshness: 90,
  }), 75);

  const dashboard = read('../frontend/src/pages/Dashboard.tsx');
  const metrics = read('../frontend/src/services/dashboard/dashboardMetrics.ts');
  assert.match(dashboard, /metrics\.complianceCoverage === null \? \[\] : \[\{ value: metrics\.complianceCoverage/);
  assert.match(dashboard, /value: metrics\.complianceCoverage === null \? 'Not assessed'/);
  assert.match(dashboard, /currentValue: metrics\.complianceCoverage === null \? null/);
  assert.match(metrics, /complianceCoverage: number \| null/);
});

test('evidence posture remains unassessed without evidence records', () => {
  const dashboard = read('../frontend/src/pages/Dashboard.tsx');

  assert.match(dashboard, /label: 'Evidence Health'[^\n]*'Not assessed'[^\n]*'No Evidence records'/);
  assert.match(dashboard, /title: 'Evidence Management'[^\n]*'Not assessed'[^\n]*'No Evidence records'/);
  assert.match(dashboard, /value: evidenceUnavailable \? 'Evidence data unavailable' : executiveData\.evidence\.length === 0 \? 'Evidence posture not assessed'/);
  assert.match(dashboard, /'No Evidence records are available for freshness assessment\.'/);
  assert.match(dashboard, /!evidenceUnavailable && executiveData\.evidence\.length \? `\$\{Math\.round[^\n]*: 'Not assessed'/);
  assert.doesNotMatch(dashboard, /executiveData\.evidence\.length \?[^\n]*: '0%'/);
});

test('control posture remains unassessed without control records', () => {
  const dashboard = read('../frontend/src/pages/Dashboard.tsx');

  assert.match(dashboard, /label: 'Risk and Control posture'[^\n]*status: risksUnavailable \|\| controlsUnavailable \|\| executiveData\.controls\.length === 0 \? 'default'/);
  assert.match(dashboard, /'No Control records available for assessment'/);
  assert.match(dashboard, /title: 'Controls & Assurance'[^\n]*'Not assessed'[^\n]*'No Control records'/);
  assert.doesNotMatch(dashboard, /risks mapped into control coverage/);
});

test('cross-domain cards do not claim canonical relationships from workload counts', () => {
  const dashboard = read('../frontend/src/pages/Dashboard.tsx');

  assert.match(dashboard, /title="Cross-Domain Posture"/);
  assert.match(dashboard, /subtitle="Current module posture and recorded workload"/);
  assert.match(dashboard, /\{crossDomainLinks\.length\} signals/);
  assert.match(dashboard, /label: 'Audit assurance workload'[^\n]*effectiveAuditSummary\.length === 0 \? 'default'/);
  assert.match(dashboard, /label: 'Reporting attestation workload'[^\n]*!reportingCenterState \? 'default'/);
  assert.match(dashboard, /label: 'Supplier risk posture'[^\n]*count: suppliersUnavailable \? 'Not assessed' : executiveData\.vendors\.length/);
  assert.match(dashboard, /label: 'AI governance posture'[^\n]*effectiveAi\.score === null \? 'default'/);
  assert.match(dashboard, /label: 'Privacy governance posture'[^\n]*!privacyState \? 'default'/);
  assert.match(dashboard, /item\.status === 'success' \? 'success' : 'default'/);
  assert.doesNotMatch(dashboard, /label: '[^']*↔[^']*'/);
  assert.doesNotMatch(dashboard, /Relationship health across domains/);
});

test('executive risk posture remains unassessed without risks in scope', () => {
  const dashboard = read('../frontend/src/pages/Dashboard.tsx');

  assert.match(dashboard, /const enterpriseRiskScore = filteredEngineRisks\.length > 0 \? enterprisePosture\.enterpriseScore : null/);
  assert.match(dashboard, /enterpriseRiskScore === null \? \[\] : \[\{ value: enterpriseRiskScore/);
  assert.match(dashboard, /label: 'Enterprise Risk Score'[\s\S]*value: enterpriseRiskScore === null \? 'Not assessed'/);
  assert.match(dashboard, /label: 'Predicted Risk Exposure'[\s\S]*currentValue: enterpriseRiskScore/);
  assert.match(dashboard, /label: 'Top Risk Domain'[^\n]*'Not assessed'[^\n]*'default'/);
  assert.match(dashboard, /label: 'Next Committee Action'[^\n]*'No recorded action'[^\n]*'default'/);
  assert.match(dashboard, /value: metrics\.priorityRisks\[0\][^\n]*'Risk posture not assessed'/);
  assert.doesNotMatch(dashboard, /No elevated domain|No immediate action|No framework gap'/);
});

test('executive health remains unassessed when every component is absent', () => {
  const dashboard = read('../frontend/src/pages/Dashboard.tsx');

  assert.match(dashboard, /if \(executiveHealthComponents\.length === 0\) return null/);
  assert.match(dashboard, /score: number \| null/);
  assert.match(dashboard, /score === null \? 'Not assessed' : clamp\(score\)/);
  assert.match(dashboard, /score === null \? 'Awaiting recorded assessments'/);
  assert.match(dashboard, /Recorded inputs \{inputCoverage\}/);
  assert.match(dashboard, /'No recorded Executive Health components are available\.'/);
  assert.equal((dashboard.match(/tone === 'success' \? 'success' : 'default'/g) || []).length >= 2, true);
});

test('unavailable executive modules do not render synthetic zero measurements', () => {
  const dashboard = read('../frontend/src/pages/Dashboard.tsx');

  assert.match(dashboard, /esgState \? `\$\{esgState\.summary\.overallScore\}%` : 'Not assessed'/);
  assert.match(dashboard, /esgState \? `\$\{esgState\.summary\.carbonFootprint\} tCO2e` : 'Not assessed'/);
  assert.match(dashboard, /privacyState \? privacyState\.summary\.piiAssets : 'Not assessed'/);
  assert.match(dashboard, /privacyState \? privacyState\.summary\.openPrivacyRisks : 'Not assessed'/);
  assert.match(dashboard, /privacyState \? privacyState\.summary\.dsarRequests : 'Not assessed'/);
  assert.match(dashboard, /reportingCenterState \? reportingCenterState\.summary\.generatedThisMonth : 'Not assessed'/);
  assert.match(dashboard, /reportingCenterState \? reportingCenterState\.summary\.awaitingAttestation : 'Not assessed'/);
  assert.match(dashboard, /reportingCenterState \? reportingCenterState\.summary\.scheduledReports : 'Not assessed'/);
  assert.doesNotMatch(dashboard, /esgState \? `\$\{esgState\.summary\.(?:overallScore|supplierEsgRating|complianceStatus)\}%` : '0%'/);
});

test('unavailable business continuity does not render synthetic workload counts', () => {
  const dashboard = read('../frontend/src/pages/Dashboard.tsx');

  assert.match(dashboard, /businessContinuityState \? businessContinuityState\.criticalServices\.length : 'Not assessed'/);
  assert.match(dashboard, /businessContinuityState[\s\S]*businessContinuityState\.exercises\.filter[\s\S]*: 'Not assessed'/);
  assert.match(dashboard, /businessContinuityState[\s\S]*businessContinuityState\.recoveryPlans\.filter[\s\S]*: 'Not assessed'/);
});

test('unavailable AI governance does not render synthetic inventory counts', () => {
  const dashboard = read('../frontend/src/pages/Dashboard.tsx');

  assert.match(dashboard, /aiGovernanceState \? aiGovernanceState\.summary\.aiSystems : 'Not assessed'/);
  assert.match(dashboard, /aiGovernanceState \? aiGovernanceState\.summary\.highRiskAi : 'Not assessed'/);
  assert.match(dashboard, /aiGovernanceState[\s\S]*aiGovernanceState\.incidents\.filter[\s\S]*: 'Not assessed'/);
  assert.match(dashboard, /'AI Governance data is unavailable for assessment\.'/);
  assert.match(dashboard, /tone: aiGovernanceScore === null \? 'default'/);
});

test('unavailable training intake remains distinct from recorded zero workload', () => {
  const dashboard = read('../frontend/src/pages/Dashboard.tsx');

  assert.match(dashboard, /useState<TrainingDashboardSummary \| null>\(null\)/);
  assert.match(dashboard, /trainingResult\.status === 'fulfilled' \? trainingResult\.value\.data \|\| null : null/);
  assert.match(dashboard, /detail: trainingSummary \? `\$\{effectiveTrainingSummary\.overdueAssignments\} overdue` : 'Training data unavailable'/);
  assert.match(dashboard, /label: 'Overdue training'[^\r\n]*trainingSummary \? effectiveTrainingSummary\.overdueAssignments : 'Not assessed'/);
  assert.match(dashboard, /trainingSummary \? trainingSummary\.activeCampaigns \|\| 0 : 'Not assessed'/);
});

test('partial executive source failures are disclosed instead of silently collapsed', () => {
  const dashboard = read('../frontend/src/pages/Dashboard.tsx');

  assert.match(dashboard, /const \[unavailableDataSources, setUnavailableDataSources\] = useState<string\[\]>\(\[\]\)/);
  assert.match(dashboard, /setUnavailableDataSources\(results\.flatMap/);
  assert.match(dashboard, /result\.status === 'rejected' \? \[sourceLabels\[index\]\] : \[\]/);
  assert.match(dashboard, /role="alert"/);
  assert.match(dashboard, /Some Executive data is unavailable\./);
  assert.match(dashboard, /may be incomplete or shown as not assessed\./);
});

test('partial executive source failures provide a bounded retry', () => {
  const dashboard = read('../frontend/src/pages/Dashboard.tsx');

  assert.match(dashboard, /const \[dataRefreshKey, setDataRefreshKey\] = useState\(0\)/);
  assert.match(dashboard, /\}, \[currentWorkspace\.id, dataRefreshKey\]\)/);
  assert.match(dashboard, /onClick=\{\(\) => setDataRefreshKey\(\(current\) => current \+ 1\)\}/);
  assert.match(dashboard, />\s*Retry data\s*<\/Button>/);
});

test('executive reporting navigation does not claim to export or create a board pack', () => {
  const dashboard = read('../frontend/src/pages/Dashboard.tsx');

  assert.match(dashboard, /onOpenReporting: \(\) => void/);
  assert.match(dashboard, /onOpenReporting=\{\(\) => navigateTo\('reports'\)\}/);
  assert.doesNotMatch(dashboard, />Export Snapshot<\/Button>/);
  assert.doesNotMatch(dashboard, />Prepare Board Pack<\/Button>/);
  assert.equal((dashboard.match(/>Open Reporting Center<\/Button>/g) || []).length >= 2, true);
});

test('unassessed executive KPIs use neutral rather than warning posture', () => {
  const dashboard = read('../frontend/src/pages/Dashboard.tsx');

  assert.match(dashboard, /title: 'Audit Readiness'[^\r\n]*'No recorded audit assessment'[^\r\n]*auditAverage === null \? 'default'/);
  assert.equal((dashboard.match(/tone: [^\r\n]* === null \? 'default' : getToneFromScore/g) || []).length >= 6, true);
  assert.match(dashboard, /tone: auditAverage === null \? 'default' as Tone : enterprisePosture\.exceptions\.auditBlockers > 0 \? 'warning'/);
  assert.doesNotMatch(dashboard, /tone: (?:enterpriseRiskScore|metrics\.complianceCoverage|auditAverage|vendorExposureScore|resilienceScore|aiGovernanceScore) === null \? 'warning'/);
});

test('governance review workload is not presented as exceptions or overdue policy evidence', () => {
  const dashboard = read('../frontend/src/pages/Dashboard.tsx');

  assert.match(dashboard, /label: 'Policy Reviews'[^\r\n]*'Not assessed'[^\r\n]*'No governance records'/);
  assert.match(dashboard, /label: 'Pending Policy Reviews'/);
  assert.match(dashboard, /label: 'Pending policy reviews'/);
  assert.match(dashboard, /title: 'Governance & Policies'[^\r\n]*'Not assessed'[^\r\n]*'No governance records'/);
  assert.doesNotMatch(dashboard, /label: 'Policy Exceptions'/);
  assert.doesNotMatch(dashboard, /label: 'Overdue policies'/);
});

test('executive health discloses recorded input coverage without inventing confidence', () => {
  const dashboard = read('../frontend/src/pages/Dashboard.tsx');

  assert.match(dashboard, /const executiveHealthComponents = useMemo/);
  assert.match(dashboard, /const executiveHealthInputCoverage = `\$\{executiveHealthComponents\.length\}\/6`/);
  assert.match(dashboard, /Recorded inputs \{inputCoverage\}/);
  assert.doesNotMatch(dashboard, /populatedSignals|freshnessPenalty/);
  assert.doesNotMatch(dashboard, /Confidence \{score === null \? 'Unavailable'/);
});

test('executive audit alerts describe readiness workload without inventing overdue audits', () => {
  const dashboard = read('../frontend/src/pages/Dashboard.tsx');

  assert.match(dashboard, /const auditReadinessPressureAreas = effectiveAuditSummary\.filter\(\(item\) => item\.openItems > 2\)\.length/);
  assert.match(dashboard, /label: 'Audit Areas with >2 Open Items'/);
  assert.match(dashboard, /'Readiness areas with more than two open items\.'/);
  assert.match(dashboard, /effectiveAuditSummary\.length === 0 \? 'default'/);
  assert.doesNotMatch(dashboard, /label: 'Overdue Audits'/);
});

test('executive alerts stay neutral when their source register is unavailable', () => {
  const dashboard = read('../frontend/src/pages/Dashboard.tsx');

  assert.match(dashboard, /label: 'Critical Risks'[^\n]*executiveData\.risks\.length === 0 \? 'default'/);
  assert.match(dashboard, /label: 'High\/Critical Suppliers'[^\n]*executiveData\.vendors\.length === 0 \? 'default'/);
  assert.match(dashboard, /label: 'Expired Evidence'[^\n]*executiveData\.evidence\.length === 0 \? 'default'/);
  assert.match(dashboard, /label: 'Failed Controls'[^\n]*executiveData\.controls\.length === 0 \? 'default'/);
  assert.match(dashboard, /label: 'High-Risk AI Systems'[^\n]*effectiveAi\.score === null \? 'default'/);
  assert.doesNotMatch(dashboard, /requiring committee oversight|concentration and remediation watchpoints|AI Governance Issues/);
});

test('executive action center distinguishes unavailable sources from recorded zero workload', () => {
  const dashboard = read('../frontend/src/pages/Dashboard.tsx');

  for (const source of ['Risks', 'Controls', 'Evidence', 'Audit readiness', 'Suppliers', 'Issues']) {
    assert.match(dashboard, new RegExp(`unavailableDataSources\\.includes\\('${source}'\\) \\? 'Not assessed'`));
    assert.match(dashboard, new RegExp(`unavailableDataSources\\.includes\\('${source}'\\) \\? 'default'`));
  }
  assert.match(dashboard, /item\.tone === 'success' \? 'success' : 'default'/);
});

test('executive issue summaries disclose unavailable source data', () => {
  const dashboard = read('../frontend/src/pages/Dashboard.tsx');

  assert.match(dashboard, /const issuesUnavailable = unavailableDataSources\.includes\('Issues'\)/);
  assert.match(dashboard, /label: 'Open Issues'[^\r\n]*issuesUnavailable \? 'Not assessed' : openIssues[^\r\n]*'Issue data unavailable'/);
  assert.match(dashboard, /issuesUnavailable \? 'Not assessed' : openIssues/);
  assert.match(dashboard, /issuesUnavailable \? 'Issue data unavailable for due-date analysis'/);
});

test('executive evidence surfaces do not turn a rejected source into zero metrics', () => {
  const dashboard = read('../frontend/src/pages/Dashboard.tsx');

  assert.match(dashboard, /const evidenceUnavailable = unavailableDataSources\.includes\('Evidence'\)/);
  assert.match(dashboard, /evidenceUnavailable \? 'Evidence data unavailable' : executiveData\.evidence\.length/);
  assert.match(dashboard, /evidenceUnavailable \? 'Evidence data is unavailable for assessment\.'/);
  assert.match(dashboard, /controlsUnavailable \|\| evidenceUnavailable \? 'Control or Evidence data unavailable for assessment'/);
  assert.equal((dashboard.match(/evidenceUnavailable \? 'Not assessed' : evidenceHealth\./g) || []).length >= 8, true);
  assert.match(dashboard, /evidenceUnavailable \? 'Evidence data unavailable for activity analysis'/);
});

test('executive control surfaces do not turn a rejected source into zero metrics', () => {
  const dashboard = read('../frontend/src/pages/Dashboard.tsx');

  assert.match(dashboard, /const controlsUnavailable = unavailableDataSources\.includes\('Controls'\)/);
  assert.match(dashboard, /controlsUnavailable \? 'Control data is unavailable for assessment\.'/);
  assert.match(dashboard, /risksUnavailable \|\| controlsUnavailable \? 'Risk or Control data unavailable for assessment'/);
  assert.match(dashboard, /controlsUnavailable \? 'Control data unavailable' : executiveData\.controls\.length/);
  assert.equal((dashboard.match(/controlsUnavailable \? 'Not assessed' : controlCounts\./g) || []).length >= 7, true);
  assert.match(dashboard, /controlsUnavailable \? 'Control data unavailable for compliance analysis'/);
});

test('executive risk surfaces do not turn a rejected source into zero metrics', () => {
  const dashboard = read('../frontend/src/pages/Dashboard.tsx');

  assert.match(dashboard, /const risksUnavailable = unavailableDataSources\.includes\('Risks'\)/);
  assert.match(dashboard, /risksUnavailable \? 'Risk data is unavailable for assessment\.'/);
  assert.match(dashboard, /risksUnavailable \? 'Risk data unavailable' : enterpriseRiskScore/);
  assert.match(dashboard, /risksUnavailable \? <div role="status"[^\n]*>Risk data unavailable for heatmap analysis<\/div>/);
  assert.equal((dashboard.match(/risksUnavailable \? 'Not assessed' :/g) || []).length >= 7, true);
  assert.match(dashboard, /risksUnavailable \? 'Risk data unavailable for activity analysis'/);
});

test('executive supplier surfaces do not turn a rejected source into zero metrics', () => {
  const dashboard = read('../frontend/src/pages/Dashboard.tsx');

  assert.match(dashboard, /const suppliersUnavailable = unavailableDataSources\.includes\('Suppliers'\)/);
  assert.match(dashboard, /suppliersUnavailable \? 'Supplier data is unavailable for assessment\.'/);
  assert.match(dashboard, /suppliersUnavailable \? 'Supplier data unavailable' : vendorExposureScore/);
  assert.equal((dashboard.match(/suppliersUnavailable \? 'Not assessed' :/g) || []).length >= 6, true);
  assert.match(dashboard, /suppliersUnavailable \? 'Supplier data unavailable for trend analysis'/);
  assert.match(dashboard, /suppliersUnavailable \? 'Supplier data unavailable for tier analysis'/);
});

test('executive governance surfaces preserve independent source availability', () => {
  const dashboard = read('../frontend/src/pages/Dashboard.tsx');

  assert.match(dashboard, /const governanceDocumentsUnavailable = unavailableDataSources\.includes\('Governance documents'\)/);
  assert.match(dashboard, /const reviewTasksUnavailable = unavailableDataSources\.includes\('Review tasks'\)/);
  assert.match(dashboard, /reviewTasksUnavailable \? 'Review task data is unavailable for assessment\.'/);
  assert.match(dashboard, /governanceDocumentsUnavailable \? 'Governance document data is unavailable; recorded review tasks remain visible\.'/);
  assert.equal((dashboard.match(/reviewTasksUnavailable \? 'Not assessed' :/g) || []).length >= 4, true);
  assert.match(dashboard, /governanceDocumentsUnavailable \? 'Not assessed' : data\.governanceDocuments\.length/);
});

test('executive audit surfaces do not turn a rejected source into empty assessment evidence', () => {
  const dashboard = read('../frontend/src/pages/Dashboard.tsx');

  assert.match(dashboard, /const auditReadinessUnavailable = unavailableDataSources\.includes\('Audit readiness'\)/);
  assert.match(dashboard, /auditReadinessUnavailable \? 'Audit readiness data is unavailable for assessment\.'/);
  assert.match(dashboard, /auditReadinessUnavailable \? 'Audit readiness data unavailable' : auditAverage/);
  assert.equal((dashboard.match(/auditReadinessUnavailable \? 'Not assessed' :/g) || []).length >= 2, true);
  assert.match(dashboard, /auditReadinessUnavailable \? 'Audit readiness data unavailable for status analysis'/);
  assert.match(dashboard, /auditReadinessUnavailable \? 'Audit readiness data unavailable for trend analysis'/);
});

test('executive regulatory summaries do not turn unavailable or absent assessments into zero', () => {
  const dashboard = read('../frontend/src/pages/Dashboard.tsx');

  assert.match(dashboard, /const regulatoryComplianceUnavailable = unavailableDataSources\.includes\('Regulatory compliance'\)/);
  assert.match(dashboard, /regulatoryComplianceUnavailable \? <div role="status"[^\n]*>Regulatory compliance data is unavailable for assessment\.<\/div>/);
  assert.equal((dashboard.match(/regulatorySummary \? regulatorySummary\.[a-zA-Z]+ : 'Not assessed'/g) || []).length >= 6, true);
  assert.doesNotMatch(dashboard, /regulatorySummary\?\.[a-zA-Z]+ \|\| 0/);
});

test('executive risk intelligence summaries preserve unavailable, absent, and recorded-zero states', () => {
  const dashboard = read('../frontend/src/pages/Dashboard.tsx');

  assert.match(dashboard, /const riskIntelligenceUnavailable = unavailableDataSources\.includes\('Risk intelligence'\)/);
  assert.match(dashboard, /riskIntelligenceUnavailable \? <div role="status"[^\n]*>Risk Intelligence data is unavailable for assessment\.<\/div>/);
  assert.equal((dashboard.match(/riskIntelligenceSummary \? riskIntelligenceSummary\.summary\.[a-zA-Z]+ : 'Not assessed'/g) || []).length, 3);
  assert.match(dashboard, /riskIntelligenceUnavailable \? 'Risk Intelligence narrative and forecast data cannot be assessed until the source is available\.'/);
  assert.doesNotMatch(dashboard, /riskIntelligenceSummary\?\.summary\.[a-zA-Z]+ \|\| 0/);
});

test('executive calendar discloses unavailable review sources without hiding available entries', () => {
  const dashboard = read('../frontend/src/pages/Dashboard.tsx');

  assert.match(dashboard, /const supplierAssessmentsUnavailable = unavailableDataSources\.includes\('Supplier assessments'\)/);
  assert.match(dashboard, /risksUnavailable \? \[\] : scopedRisks/);
  assert.match(dashboard, /supplierAssessmentsUnavailable \? \[\] : executiveData\.vendorAssessments/);
  assert.match(dashboard, /Calendar is partial because \{unavailableSources\.join\(' and '\)\} data is unavailable\./);
  assert.match(dashboard, /executiveCalendarUnavailableSources\.length > 0 \? 'recorded · partial' : 'scheduled'/);
  assert.match(dashboard, /No upcoming reviews are recorded\./);
});

test('executive reporting panel preserves unavailable and recorded-zero states', () => {
  const dashboard = read('../frontend/src/pages/Dashboard.tsx');

  assert.match(dashboard, /const reportingCenterUnavailable = unavailableDataSources\.includes\('Reporting Center'\)/);
  assert.match(dashboard, /reportingCenterUnavailable \|\| !reportingCenterState \? 'Not assessed' : `\$\{reportingCenterState\.summary\.generatedThisMonth\} generated`/);
  assert.match(dashboard, /reportingCenterUnavailable \|\| !reportingCenterState \? 'Reporting Center data is unavailable for assessment\.' : 'No report packs have been generated\.'/);
  assert.match(dashboard, /reportingCenterUnavailable \|\| !reportingCenterState\s*\? 'Reporting Center data unavailable'/);
  assert.doesNotMatch(dashboard, /reportingCenterState\?\.summary\.(?:generatedThisMonth|awaitingAttestation|scheduledReports) \|\| 0/);
});

test('executive KPIs and trends distinguish unavailable module data from empty history', () => {
  const dashboard = read('../frontend/src/pages/Dashboard.tsx');

  assert.match(dashboard, /const trainingUnavailable = unavailableDataSources\.includes\('Training'\)/);
  assert.match(dashboard, /const businessContinuityUnavailable = unavailableDataSources\.includes\('Business Continuity'\)/);
  assert.match(dashboard, /const aiGovernanceUnavailable = unavailableDataSources\.includes\('AI Governance'\)/);
  assert.match(dashboard, /businessContinuityUnavailable \? 'Business Continuity data unavailable' : resilienceScore === null \? 'No recorded resilience assessment'/);
  assert.match(dashboard, /aiGovernanceUnavailable \? 'AI Governance data unavailable' : aiGovernanceScore === null \? 'No recorded compliance assessment'/);
  assert.match(dashboard, /label: 'Resilience Score'[\s\S]*?path: 'business-continuity',\s*delta: businessContinuityUnavailable \? 'Data unavailable' : 'No trend'/);
  assert.match(dashboard, /label: 'AI Governance Score'[\s\S]*?path: 'ai-governance',\s*delta: aiGovernanceUnavailable \? 'Data unavailable' : 'No trend'/);
  assert.match(dashboard, /label: 'Enterprise Risk Score'[\s\S]*?path: 'risks',\s*delta: risksUnavailable \? 'Data unavailable' : 'No trend'/);
  assert.match(dashboard, /label: 'Compliance Score'[\s\S]*?path: 'compliance-workspace',\s*delta: complianceUnavailableInputs\.length > 0 \? 'Partial data' : 'No trend'/);
  assert.match(dashboard, /aiGovernanceUnavailable \? 'AI Governance data unavailable for trend analysis' : 'No AI governance trend available yet'/);
  assert.match(dashboard, /trainingUnavailable \? 'Training data unavailable for trend analysis' : 'No training trend available yet'/);
});

test('executive cross-domain badges do not show zero for unavailable sources', () => {
  const dashboard = read('../frontend/src/pages/Dashboard.tsx');

  assert.match(dashboard, /count: number \| 'Not assessed'/);
  assert.match(dashboard, /const privacyGovernanceUnavailable = unavailableDataSources\.includes\('Privacy Governance'\)/);
  for (const guard of [
    'risksUnavailable \\|\\| controlsUnavailable',
    'controlsUnavailable \\|\\| evidenceUnavailable',
    'auditReadinessUnavailable',
    'controlsUnavailable',
    'reportingCenterUnavailable \\|\\| !reportingCenterState',
    'suppliersUnavailable',
    'aiGovernanceUnavailable \\|\\| effectiveAi\\.score === null',
    'privacyGovernanceUnavailable \\|\\| !privacyState',
  ]) {
    assert.match(dashboard, new RegExp(`count: ${guard} \\? 'Not assessed' :`));
  }
  assert.doesNotMatch(dashboard, /count: reportingCenterState\?\.generatedReports\.length \|\| 0/);
  assert.doesNotMatch(dashboard, /count: privacyState\?\.summary\.openPrivacyRisks \|\| 0/);
});

test('executive primary KPIs disclose unavailable and partial source coverage', () => {
  const dashboard = read('../frontend/src/pages/Dashboard.tsx');

  assert.match(dashboard, /const complianceUnavailableInputs = \[/);
  for (const source of ['Control', 'Evidence', 'Audit readiness', 'Risk']) {
    assert.match(dashboard, new RegExp(`\\? \\['${source}'\\] : \\[\\]`));
  }
  assert.match(dashboard, /Partial inputs: \$\{complianceUnavailableInputLabel\} unavailable/);
  assert.match(dashboard, /Partial data: \$\{complianceUnavailableInputLabel\} unavailable/);
  assert.equal((dashboard.match(/metrics\.complianceCoverage === null \|\| complianceUnavailableInputs\.length > 0 \? 'default'/g) || []).length, 2);
  assert.match(dashboard, /complianceUnavailableInputs\.length > 0 \? 'Partial data' : 'No trend'/);
  assert.match(dashboard, /label: 'Enterprise Risk Score'[\s\S]*?delta: risksUnavailable \? 'Data unavailable' : 'No trend'/);
  assert.match(dashboard, /label: 'Audit Readiness'[\s\S]*?delta: auditReadinessUnavailable \? 'Data unavailable' : 'No trend'/);
  assert.match(dashboard, /label: 'Vendor Exposure'[\s\S]*?delta: suppliersUnavailable \? 'Data unavailable' : 'No trend'/);
});

test('executive forecast cards distinguish unavailable inputs from absent forecast output', () => {
  const dashboard = read('../frontend/src/pages/Dashboard.tsx');

  assert.match(dashboard, /label: 'Predicted Risk Exposure'[\s\S]*?detail: risksUnavailable \? 'Risk data unavailable; no forecast can be assessed' : 'No recorded forecast model output'/);
  assert.match(dashboard, /label: 'Compliance Forecast'[\s\S]*?detail: complianceUnavailableInputs\.length > 0[\s\S]*?Partial current inputs: \$\{complianceUnavailableInputLabel\} unavailable; no forecast can be assessed/);
  assert.match(dashboard, /label: 'Audit Readiness Forecast'[\s\S]*?detail: auditReadinessUnavailable \? 'Audit readiness data unavailable; no forecast can be assessed' : 'No recorded forecast model output'/);
  assert.match(dashboard, /label: 'Vendor Forecast'[\s\S]*?detail: suppliersUnavailable \? 'Supplier data unavailable; no forecast can be assessed' : 'No recorded forecast model output'/);
});

test('executive intelligence panels distinguish rejected module data from empty state guidance', () => {
  const dashboard = read('../frontend/src/pages/Dashboard.tsx');

  assert.match(dashboard, /const esgManagementUnavailable = unavailableDataSources\.includes\('ESG Management'\)/);
  for (const [guard, message] of [
    ['aiGovernanceUnavailable', 'AI Governance data is unavailable for assessment.'],
    ['esgManagementUnavailable', 'ESG Management data is unavailable for assessment.'],
    ['privacyGovernanceUnavailable', 'Privacy Governance data is unavailable for assessment.'],
  ]) {
    assert.match(dashboard, new RegExp(`\\{${guard} \\? <div role="status"[^>]*>${message.replace('.', '\\.')}`));
    assert.match(dashboard, new RegExp(`\\{${guard}[\\s\\S]*?\\? '${message.replace('.', '\\.')}'`));
  }
});

test('executive training and resilience panels disclose rejected source data', () => {
  const dashboard = read('../frontend/src/pages/Dashboard.tsx');

  assert.match(dashboard, /\{trainingUnavailable \? <div role="status"[^>]*>Training data is unavailable for assessment\.<\/div> : null\}/);
  assert.match(dashboard, /\{businessContinuityUnavailable \? <div role="status"[^>]*>Business Continuity data is unavailable for assessment\.<\/div> : null\}/);
});
