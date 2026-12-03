import * as repo from '../../repositories/continuousAssuranceRepo.js';
import type { AssuranceException, AssuranceNotification, AssuranceReport, AssuranceSetting, AutomatedTest, CcmPermission, CcmWorkspaceRole, ComplianceDrift, Connector, ContinuousAssuranceAnalytics, ContinuousAssuranceOverview, ContinuousAssuranceState, ControlMonitor, EvidenceCollectionJob, NotificationPreference, NotificationStatus, RemediationTask, Severity, TestResultStatus } from '../../types/continuousAssurance.js';
import { continuousAssurancePermissionMap } from '../../types/continuousAssurance.js';
import { assertWorkspaceLinks } from '../workspaceLinkValidation.js';
import { recordActivity } from '../activityLedger/activityLedger.js';

type Actor = { userId: string; name: string; role: string };
const makeActor = (name = 'Workspace Operator', userId = 'unknown-user', role = 'viewer'): Actor => ({ name, userId, role });
const errorWithStatus = (message: string, status: number) => { const error = new Error(message); (error as Error & { status?: number }).status = status; return error; };
const unavailable = (capability: string) => errorWithStatus(`${capability} is unavailable until an approved provider is configured`, 501);

export function ensureContinuousAssuranceSchema() { return Promise.resolve(); }

export function assertCcmPermission(role: string | null | undefined, permission: CcmPermission) {
  const normalizedRole = (role || 'viewer') as CcmWorkspaceRole;
  if (!continuousAssurancePermissionMap[permission].includes(normalizedRole)) throw errorWithStatus(`Insufficient permission for ${permission}`, 403);
}

async function logActivity(workspaceId: string, who: Actor, action: string, targetType: string, targetId: string, targetName: string, notes: string, severity: 'low'|'medium'|'high'|'critical' = 'low') {
  await recordActivity({ workspaceId, actorUserId: who.userId, actorName: who.name, actorRole: who.role, action,
    category: 'control', targetType, targetId, targetName, outcome: 'success', severity, source: 'backend', notes });
}

export function buildAnalytics(monitors: ControlMonitor[], exceptions: AssuranceException[]): ContinuousAssuranceAnalytics {
  const currentMonitors = monitors.filter(item => item.status !== 'archived');
  const frameworks = new Map<string, number>();
  const domains = new Map<string, { passed: number; failed: number }>();
  currentMonitors.forEach((monitor) => {
    frameworks.set(monitor.framework, (frameworks.get(monitor.framework) || 0) + 1);
    const counts = domains.get(monitor.framework) || { passed: 0, failed: 0 };
    if (monitor.result === 'passed') counts.passed += 1;
    if (monitor.result === 'failed') counts.failed += 1;
    domains.set(monitor.framework, counts);
  });
  return {
    controlsByFramework: [...frameworks].map(([framework, count]) => ({ framework, count })),
    passFailByDomain: [...domains].map(([domain, counts]) => ({ domain, ...counts })),
    exceptionsBySeverity: (['low','medium','high','critical'] as Severity[]).map(severity => ({ severity, count: exceptions.filter(item => item.severity === severity && !['resolved','accepted'].includes(item.status)).length })),
    evidenceFreshnessTrend: [], connectorReliabilityTrend: [], assuranceScoreByMonth: [],
    controlFailureRecurrence: currentMonitors.filter(item => item.result === 'failed').map(item => ({ control: item.controlName, count: 1 })),
    topFailingControls: currentMonitors.filter(item => item.result === 'failed').map(item => ({ control: item.controlName, count: 1 })),
    topOverdueEvidence: [], coverageByBusinessUnit: [],
  };
}

export function buildOverview(monitors: ControlMonitor[], tests: AutomatedTest[], exceptions: AssuranceException[], data: ContinuousAssuranceAnalytics): ContinuousAssuranceOverview {
  const active = monitors.filter(item => !['disabled', 'archived'].includes(item.status));
  const passing = active.filter(item => item.result === 'passed').length;
  const failing = active.filter(item => item.result === 'failed').length;
  const warning = active.filter(item => item.result === 'warning').length;
  const open = exceptions.filter(item => !['resolved','accepted'].includes(item.status)).length;
  const scoreAvailable = active.length > 0;
  const score = active.length ? Math.max(0, Math.round((passing / active.length) * 100 - open * 3)) : 0;
  return {
    score, scoreAvailable, status: score >= 85 ? 'strong' : score >= 65 ? 'stable' : score >= 40 ? 'degraded' : 'critical', trend: 'stable',
    topDrivers: [
      { label: 'Passing monitored controls', value: passing, weight: 60, contribution: active.length ? Math.round((passing / active.length) * 60) : 0 },
      { label: 'Open assurance exceptions', value: open, weight: 40, contribution: Math.max(0, 40 - open * 5) },
    ],
    controlsMonitored: active.length, controlsPassing: passing, controlsFailing: failing, controlsDegraded: warning,
    evidenceCollectedAutomatically: 0, evidenceMissing: 0, complianceDriftAlerts: 0, connectorHealth: 0,
    openExceptions: open, failedTests: tests.filter(item => item.enabled && item.lastResult === 'failed').length, upcomingControlReviews: 0,
    controlHealthTrend: [], testPassFailTrend: [], evidenceCollectionTrend: [], complianceDriftTrend: [],
    frameworkAssuranceCoverage: data.controlsByFramework.map(item => ({ framework: item.framework, coverage: item.count })),
    connectorStatusDistribution: [], exceptionSeverityDistribution: data.exceptionsBySeverity, notifications: [],
  };
}

export async function getContinuousAssuranceState(workspaceId: string): Promise<ContinuousAssuranceState> {
  const [monitors, tests, testRuns, exceptions, remediationTasks, notifications, notificationPreferences, reports, settings] = await Promise.all([
    repo.listMonitors(workspaceId), repo.listTests(workspaceId), repo.listRuns(workspaceId), repo.listExceptions(workspaceId), repo.listTasks(workspaceId), repo.listNotifications(workspaceId), repo.listNotificationPreferences(workspaceId), repo.listReports(workspaceId), repo.getSettings(workspaceId),
  ]);
  const data = buildAnalytics(monitors, exceptions);
  const overview = buildOverview(monitors, tests, exceptions, data);
  overview.notifications = notifications.filter(item => item.status === 'unread').slice(0, 5);
  return { overview, monitors, tests, testRuns, evidenceJobs: [], connectors: [], connectorSyncLogs: [], drift: [], exceptions, remediationTasks, notifications, notificationPreferences, connectorConfigurations: [], reports, settings, analytics: data };
}

export const listControlMonitors = repo.listMonitors;
export const listAutomatedTests = repo.listTests;
export const listAssuranceExceptions = repo.listExceptions;
export const listRemediationTasks = repo.listTasks;
export async function listEvidenceJobs(_workspaceId: string): Promise<EvidenceCollectionJob[]> { return []; }
export async function listConnectors(_workspaceId: string): Promise<Connector[]> { return []; }
export async function listComplianceDrift(_workspaceId: string): Promise<ComplianceDrift[]> { return []; }
export const listContinuousAssuranceReports = repo.listReports;
export const listAssuranceNotifications = repo.listNotifications;

export async function createControlMonitor(workspaceId: string, role: string | null | undefined, input: Partial<ControlMonitor>, actorName = 'Workspace Operator', actorUserId = 'unknown-user') {
  assertCcmPermission(role, 'manage_control_monitors');
  const required = ['name','controlId','controlName','framework','controlObjective','testType','frequency','owner'] as const;
  if (required.some(key => !String(input[key] || '').trim())) throw errorWithStatus(`Required monitor fields: ${required.join(', ')}`, 400);
  await assertWorkspaceLinks(workspaceId, { controls: [input.controlId!] });
  const who = makeActor(actorName, actorUserId, role || 'viewer');
  const monitor = await repo.createMonitorWithTest(workspaceId, { name: input.name!, controlId: input.controlId!, controlName: input.controlName!, framework: input.framework!, frameworkId: input.frameworkId, controlObjective: input.controlObjective!, testType: input.testType!, frequency: input.frequency!, owner: input.owner!, nextRun: input.nextRun }, who);
  await logActivity(workspaceId, who, 'control_monitor_created', 'control_monitor', monitor.id, monitor.name, 'Persisted continuous assurance monitor and test created.');
  return monitor;
}

export async function updateControlMonitor(workspaceId: string, role: string | null | undefined, id: string, patch: Partial<ControlMonitor>, actorName = 'Workspace Operator', actorUserId = 'unknown-user') {
  assertCcmPermission(role, 'manage_control_monitors');
  if (patch.controlId || patch.id || patch.workspaceId) throw errorWithStatus('Monitor identity and linked control cannot be changed', 400);
  if (patch.status === 'archived' || patch.archivedAt || patch.archivedByUserId || patch.archiveReason) throw errorWithStatus('Use the governed archive action to archive a monitor', 400);
  const updated = await repo.updateMonitor(workspaceId, id, patch);
  if (!updated) throw errorWithStatus('Control monitor not found in this workspace', 404);
  await logActivity(workspaceId, makeActor(actorName, actorUserId, role || 'viewer'), 'control_monitor_updated', 'control_monitor', id, updated.name, 'Continuous assurance monitor updated.');
  return updated;
}

export async function archiveControlMonitor(workspaceId: string, role: string | null | undefined, id: string, reason: string, actorName = 'Workspace Operator', actorUserId = 'unknown-user') {
  assertCcmPermission(role, 'manage_control_monitors');
  const normalizedReason = String(reason || '').trim();
  if (normalizedReason.length < 10 || normalizedReason.length > 1000) throw errorWithStatus('Archive reason must be between 10 and 1000 characters', 400);
  const who = makeActor(actorName, actorUserId, role || 'viewer');
  const archived = await repo.archiveMonitor(workspaceId, id, normalizedReason, who);
  if (!archived) throw errorWithStatus('Control monitor not found in this workspace', 404);
  await logActivity(workspaceId, who, 'control_monitor_archived', 'control_monitor', id, archived.name, `Monitor archived without deleting its history. Reason: ${normalizedReason}`);
  return archived;
}

export async function updateAutomatedTest(workspaceId: string, role: string | null | undefined, id: string, patch: Partial<AutomatedTest>, actorName = 'Workspace Operator', actorUserId = 'unknown-user') {
  assertCcmPermission(role, 'run_automated_tests');
  if (patch.id || patch.workspaceId || patch.monitorId || patch.lastResult || patch.lastRun) throw errorWithStatus('Test identity and recorded results cannot be edited', 400);
  const updated = await repo.updateTest(workspaceId, id, patch);
  if (!updated) throw errorWithStatus('Automated test not found in this workspace', 404);
  await logActivity(workspaceId, makeActor(actorName, actorUserId, role || 'viewer'), 'control_test_updated', 'control_test', id, updated.name, 'Control test configuration updated.');
  return updated;
}

export async function runAutomatedTest(workspaceId: string, role: string | null | undefined, testId: string, input: { status?: TestResultStatus; summary?: string; details?: string; evidenceIds?: string[]; severity?: Severity } = {}, actorName = 'Workspace Operator', actorUserId = 'unknown-user') {
  assertCcmPermission(role, 'run_automated_tests');
  if (!input.status || !['passed','failed','warning','not_applicable'].includes(input.status) || !input.summary?.trim() || !input.details?.trim()) throw errorWithStatus('A reviewed result, summary and details are required; tests are not executed by an external connector', 400);
  if (input.evidenceIds?.length) await assertWorkspaceLinks(workspaceId, { evidence: input.evidenceIds });
  const who = makeActor(actorName, actorUserId, role || 'viewer');
  const result = await repo.recordTestRun(workspaceId, testId, { status: input.status, summary: input.summary, details: input.details, evidenceIds: input.evidenceIds || [], severity: input.severity || 'medium' }, who);
  await logActivity(workspaceId, who, 'control_test_recorded', 'control_test', testId, result.test.name, `Reviewed test result recorded as ${input.status}.`, input.status === 'failed' ? 'high' : input.status === 'warning' ? 'medium' : 'low');
  return result;
}

export async function createAssuranceException(workspaceId: string, role: string | null | undefined, input: Partial<AssuranceException>, actorName = 'Workspace Operator', actorUserId = 'unknown-user') {
  assertCcmPermission(role, 'resolve_exceptions');
  if (!input.type?.trim() || !input.source?.trim() || !input.owner?.trim() || !input.remediationAction?.trim()) throw errorWithStatus('Exception type, source, owner and remediation action are required', 400);
  await assertWorkspaceLinks(workspaceId, { controls: input.linkedControlId ? [input.linkedControlId] : undefined, risks: input.linkedRiskId ? [input.linkedRiskId] : undefined });
  const who = makeActor(actorName, actorUserId, role || 'viewer');
  const exception = await repo.createException(workspaceId, { type: input.type, severity: input.severity || 'medium', source: input.source, linkedControlId: input.linkedControlId, linkedFramework: input.linkedFramework, linkedRiskId: input.linkedRiskId, owner: input.owner, dueDate: input.dueDate, remediationAction: input.remediationAction }, who);
  await logActivity(workspaceId, who, 'assurance_exception_created', 'assurance_exception', exception.id, exception.type, 'Assurance exception created.');
  return exception;
}

export async function updateAssuranceException(workspaceId: string, role: string | null | undefined, id: string, patch: Partial<AssuranceException>, actorName = 'Workspace Operator', actorUserId = 'unknown-user') {
  assertCcmPermission(role, 'resolve_exceptions');
  if (patch.id || patch.workspaceId || patch.linkedControlId || patch.linkedRiskId) throw errorWithStatus('Exception identity and source links cannot be changed', 400);
  if (patch.evidenceIds?.length) await assertWorkspaceLinks(workspaceId, { evidence: patch.evidenceIds });
  const who = makeActor(actorName, actorUserId, role || 'viewer');
  const updated = await repo.updateException(workspaceId, id, { owner: patch.owner, dueDate: patch.dueDate, status: patch.status, remediationAction: patch.remediationAction, evidenceIds: patch.evidenceIds, resolutionRationale: patch.resolutionRationale || undefined, actor: who });
  if (!updated) throw errorWithStatus('Assurance exception not found in this workspace', 404);
  await logActivity(workspaceId, who, 'assurance_exception_updated', 'assurance_exception', id, updated.type, `Exception status is ${updated.status}.`);
  return updated;
}

export async function createRemediationTask(workspaceId: string, role: string | null | undefined, input: Omit<RemediationTask,'id'|'workspaceId'|'createdAt'>, actorName = 'Workspace Operator', actorUserId = 'unknown-user') {
  assertCcmPermission(role, 'resolve_exceptions');
  if (!input || typeof input !== 'object') throw errorWithStatus('Remediation task details are required', 400);
  const required = ['title', 'description', 'owner', 'sourceId', 'linkedObjectId'] as const;
  if (required.some((key) => !String(input[key] || '').trim())) throw errorWithStatus('Title, description, owner and persisted source are required', 400);
  if (input.title.trim().length > 200 || input.description.trim().length > 2000 || input.owner.trim().length > 200) throw errorWithStatus('Remediation task text exceeds the supported length', 400);
  if (!['low', 'medium', 'high', 'critical'].includes(input.priority)) throw errorWithStatus('Remediation priority is invalid', 400);
  if (input.status !== 'open') throw errorWithStatus('New remediation tasks must start open', 400);
  if (!['test', 'exception'].includes(input.linkedObjectType)) throw errorWithStatus('Only persisted test and exception remediation targets are supported', 400);
  const expectedSource = input.linkedObjectType === 'test' ? 'failed_test' : 'exception';
  if (input.sourceType !== expectedSource || input.sourceId !== input.linkedObjectId) throw errorWithStatus('Remediation source must match its persisted assurance target', 400);
  if (input.dueDate && !Number.isFinite(new Date(input.dueDate).getTime())) throw errorWithStatus('Remediation due date is invalid', 400);
  const who = makeActor(actorName, actorUserId, role || 'viewer');
  const task = await repo.createTask(workspaceId, {
    ...input,
    title: input.title.trim(),
    description: input.description.trim(),
    owner: input.owner.trim(),
  }, who);
  await logActivity(workspaceId, who, 'assurance_remediation_created', 'assurance_task', task.id, task.title, task.description);
  return task;
}

export async function updateRemediationTask(workspaceId: string, role: string | null | undefined, id: string, patch: Partial<RemediationTask>, actorName = 'Workspace Operator', actorUserId = 'unknown-user') {
  assertCcmPermission(role, 'resolve_exceptions');
  if (patch.id || patch.workspaceId || patch.linkedObjectId || patch.linkedObjectType || patch.sourceId || patch.sourceType) throw errorWithStatus('Task identity and source links cannot be changed', 400);
  const keys = Object.keys(patch);
  const supported = new Set(['title', 'description', 'owner', 'priority', 'dueDate', 'status']);
  if (!keys.length) throw errorWithStatus('At least one remediation task field is required', 400);
  if (keys.some((key) => !supported.has(key))) throw errorWithStatus('One or more remediation task fields cannot be changed', 400);
  if (patch.title !== undefined && (typeof patch.title !== 'string' || !patch.title.trim() || patch.title.trim().length > 200)) throw errorWithStatus('Remediation title must be between 1 and 200 characters', 400);
  if (patch.description !== undefined && (typeof patch.description !== 'string' || !patch.description.trim() || patch.description.trim().length > 2000)) throw errorWithStatus('Remediation description must be between 1 and 2000 characters', 400);
  if (patch.owner !== undefined && (typeof patch.owner !== 'string' || !patch.owner.trim() || patch.owner.trim().length > 200)) throw errorWithStatus('Remediation owner must be between 1 and 200 characters', 400);
  if (patch.priority !== undefined && !['low', 'medium', 'high', 'critical'].includes(patch.priority)) throw errorWithStatus('Remediation priority is invalid', 400);
  if (patch.status !== undefined && !['open', 'in_progress', 'blocked', 'resolved', 'closed'].includes(patch.status)) throw errorWithStatus('Remediation status is invalid', 400);
  if (patch.dueDate && !Number.isFinite(new Date(patch.dueDate).getTime())) throw errorWithStatus('Remediation due date is invalid', 400);
  const updated = await repo.updateTask(workspaceId, id, {
    ...patch,
    ...(patch.title !== undefined ? { title: patch.title.trim() } : {}),
    ...(patch.description !== undefined ? { description: patch.description.trim() } : {}),
    ...(patch.owner !== undefined ? { owner: patch.owner.trim() } : {}),
  });
  if (!updated) throw errorWithStatus('Remediation task not found in this workspace', 404);
  await logActivity(workspaceId, makeActor(actorName, actorUserId, role || 'viewer'), 'assurance_remediation_updated', 'assurance_task', id, updated.title, `Task status is ${updated.status}.`);
  return updated;
}

export async function getContinuousAssuranceAnalytics(workspaceId: string) { return (await getContinuousAssuranceState(workspaceId)).analytics; }
export const getContinuousAssuranceSettings = repo.getSettings;
export async function updateContinuousAssuranceSettings(workspaceId: string, role: string | null | undefined, patch: Partial<AssuranceSetting>, actorName = 'Workspace Operator', actorUserId = 'unknown-user') {
  assertCcmPermission(role, 'manage_control_monitors');
  const keys = Object.keys(patch);
  if (!keys.length) throw errorWithStatus('At least one assurance setting is required', 400);
  const supported = new Set(['defaultTestFrequency', 'evidenceFreshnessPeriodDays', 'driftSeverityThreshold', 'exceptionSlaDays']);
  const unsupported = keys.filter(key => !supported.has(key));
  if (unsupported.length) throw unavailable(`Assurance automation settings (${unsupported.join(', ')})`);
  if (patch.defaultTestFrequency !== undefined && (typeof patch.defaultTestFrequency !== 'string' || !patch.defaultTestFrequency.trim() || patch.defaultTestFrequency.length > 100)) {
    throw errorWithStatus('Default test frequency must be between 1 and 100 characters', 400);
  }
  if (patch.evidenceFreshnessPeriodDays !== undefined && (typeof patch.evidenceFreshnessPeriodDays !== 'number' || !Number.isInteger(patch.evidenceFreshnessPeriodDays) || patch.evidenceFreshnessPeriodDays < 1 || patch.evidenceFreshnessPeriodDays > 3650)) {
    throw errorWithStatus('Evidence freshness period must be a whole number between 1 and 3650 days', 400);
  }
  if (patch.driftSeverityThreshold !== undefined && (typeof patch.driftSeverityThreshold !== 'string' || !['low', 'medium', 'high', 'critical'].includes(patch.driftSeverityThreshold))) {
    throw errorWithStatus('Drift severity threshold is invalid', 400);
  }
  if (patch.exceptionSlaDays !== undefined && (typeof patch.exceptionSlaDays !== 'number' || !Number.isInteger(patch.exceptionSlaDays) || patch.exceptionSlaDays < 1 || patch.exceptionSlaDays > 3650)) {
    throw errorWithStatus('Exception SLA must be a whole number between 1 and 3650 days', 400);
  }
  const updated = await repo.updateSettings(workspaceId, patch, actorUserId);
  await logActivity(workspaceId, makeActor(actorName, actorUserId, role || 'viewer'), 'assurance_settings_updated', 'assurance_settings', workspaceId, 'Continuous Assurance Settings', 'Continuous assurance settings updated.');
  return updated;
}

const assuranceReportTypes = new Set([
  'Continuous Assurance Report',
  'Control Monitoring Report',
  'Failed Controls Report',
  'Framework Assurance Report',
  'Executive Assurance Summary',
]);

export async function generateContinuousAssuranceReport(workspaceId: string, role: string | null | undefined, title: string, actorName = 'Workspace Operator', actorUserId = 'unknown-user') {
  assertCcmPermission(role, 'generate_assurance_reports');
  const normalizedTitle = String(title || '').trim();
  if (!assuranceReportTypes.has(normalizedTitle)) throw errorWithStatus('Unsupported continuous assurance report type', 400);
  const [monitors, tests, exceptions] = await Promise.all([
    repo.listMonitors(workspaceId), repo.listTests(workspaceId), repo.listExceptions(workspaceId),
  ]);
  const currentMonitors = monitors.filter(item => item.status !== 'archived');
  const activeMonitors = currentMonitors.filter(item => item.status !== 'disabled');
  const frameworks = [...new Set(activeMonitors.map(item => item.framework))].sort().map(framework => {
    const scoped = activeMonitors.filter(item => item.framework === framework);
    return {
      framework,
      monitored: scoped.length,
      passing: scoped.filter(item => item.result === 'passed').length,
      failing: scoped.filter(item => item.result === 'failed').length,
    };
  });
  const openExceptions = exceptions.filter(item => !['resolved', 'accepted'].includes(item.status));
  const generatedAt = new Date().toISOString();
  const snapshot = {
    generatedAt,
    controlsMonitored: activeMonitors.length,
    controlsPassing: activeMonitors.filter(item => item.result === 'passed').length,
    controlsFailing: activeMonitors.filter(item => item.result === 'failed').length,
    controlsDegraded: activeMonitors.filter(item => item.result === 'warning').length,
    openExceptions: openExceptions.length,
    failedTests: tests.filter(item => item.enabled && item.lastResult === 'failed').length,
    frameworks,
    exceptionSeverity: (['low', 'medium', 'high', 'critical'] as Severity[]).map(severity => ({ severity, count: openExceptions.filter(item => item.severity === severity).length })),
  };
  const summary = `${snapshot.controlsMonitored} active monitors; ${snapshot.controlsPassing} passing, ${snapshot.controlsFailing} failing, ${snapshot.controlsDegraded} degraded; ${snapshot.openExceptions} open exceptions.`;
  const who = makeActor(actorName, actorUserId, role || 'viewer');
  const report = await repo.createReport(workspaceId, { title: normalizedTitle, reportType: normalizedTitle, summary, snapshot }, who);
  await logActivity(workspaceId, who, 'assurance_report_generated', 'assurance_report', report.id, report.title, 'Persisted assurance snapshot generated from current workspace records.');
  return report;
}

const csvCell = (value: string | number) => {
  const raw = String(value);
  const safe = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  return `"${safe.replace(/"/g, '""')}"`;
};

export async function downloadContinuousAssuranceReport(workspaceId: string, role: string | null | undefined, id: string, format: string, actorName = 'Workspace Operator', actorUserId = 'unknown-user') {
  assertCcmPermission(role, 'export_assurance_reports');
  if (!['json', 'csv'].includes(format)) throw errorWithStatus('Report format must be json or csv', 400);
  const report = await repo.getReport(workspaceId, id);
  if (!report) throw errorWithStatus('Assurance report not found in this workspace', 404);
  const safeName = report.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'assurance-report';
  if (format === 'json') {
    const content = JSON.stringify({ id: report.id, title: report.title, generatedAt: report.generatedAt, generatedBy: report.generatedBy, summary: report.summary, snapshot: report.snapshot }, null, 2);
    await logActivity(workspaceId, makeActor(actorName, actorUserId, role || 'viewer'), 'assurance_report_downloaded', 'assurance_report', report.id, report.title, 'Downloaded persisted assurance snapshot as JSON.');
    return { base64: Buffer.from(content, 'utf8').toString('base64'), filename: `${safeName}.json`, contentType: 'application/json' };
  }
  const rows: Array<Array<string | number>> = [
    ['Metric', 'Value'],
    ['Generated at', report.generatedAt],
    ['Controls monitored', report.snapshot.controlsMonitored],
    ['Controls passing', report.snapshot.controlsPassing],
    ['Controls failing', report.snapshot.controlsFailing],
    ['Controls degraded', report.snapshot.controlsDegraded],
    ['Open exceptions', report.snapshot.openExceptions],
    ['Failed tests', report.snapshot.failedTests],
    [],
    ['Framework', 'Monitored', 'Passing', 'Failing'],
    ...report.snapshot.frameworks.map(item => [item.framework, item.monitored, item.passing, item.failing]),
  ];
  const content = rows.map(row => row.map(csvCell).join(',')).join('\r\n');
  await logActivity(workspaceId, makeActor(actorName, actorUserId, role || 'viewer'), 'assurance_report_downloaded', 'assurance_report', report.id, report.title, 'Downloaded persisted assurance snapshot as CSV.');
  return { base64: Buffer.from(content, 'utf8').toString('base64'), filename: `${safeName}.csv`, contentType: 'text/csv; charset=utf-8' };
}

export async function recordEvidenceDecision(..._args: unknown[]): Promise<never> { throw unavailable('Automated evidence collection'); }
export async function updateConnector(..._args: unknown[]): Promise<never> { throw unavailable('Assurance connectors'); }
export async function configureConnector(..._args: unknown[]): Promise<never> { throw unavailable('Assurance connectors'); }
export async function updateDriftItem(..._args: unknown[]): Promise<never> { throw unavailable('Connector-backed drift detection'); }
export async function closeDrift(..._args: unknown[]): Promise<never> { throw unavailable('Connector-backed drift detection'); }
export async function updateAssuranceNotification(workspaceId: string, role: string | null | undefined, id: string, patch: { status?: NotificationStatus; snoozedUntil?: string | null }, actorName = 'Workspace Operator', actorUserId = 'unknown-user'): Promise<AssuranceNotification> {
  assertCcmPermission(role, 'manage_control_monitors');
  if (!patch.status || !['read','archived','snoozed'].includes(patch.status)) throw errorWithStatus('Notification status must be read, archived, or snoozed', 400);
  let snoozedUntil: string | null = null;
  if (patch.status === 'snoozed') {
    const parsed = new Date(String(patch.snoozedUntil || ''));
    if (!Number.isFinite(parsed.getTime()) || parsed.getTime() <= Date.now()) throw errorWithStatus('A future snooze time is required', 400);
    snoozedUntil = parsed.toISOString();
  }
  const updated = await repo.updateNotification(workspaceId, id, patch.status, snoozedUntil, actorUserId);
  if (!updated) throw errorWithStatus('Assurance notification was not found or is already archived', 404);
  await logActivity(workspaceId, makeActor(actorName, actorUserId, role || 'viewer'), 'assurance_notification_updated', 'assurance_notification', id, updated.title, `Internal notification status changed to ${updated.status}.`);
  return updated;
}

export async function updateNotificationPreference(workspaceId: string, role: string | null | undefined, channel: NotificationPreference['channel'], type: NotificationPreference['type'], enabled: boolean, actorName = 'Workspace Operator', actorUserId = 'unknown-user'): Promise<NotificationPreference[]> {
  assertCcmPermission(role, 'manage_control_monitors');
  const types: NotificationPreference['type'][] = ['failed_test','drift_alert','connector_failure','missing_evidence','expired_evidence','review_assignment','approval_request','risk_escalation'];
  if (channel !== 'in_app') throw unavailable(`${channel || 'External'} notification delivery`);
  if (!types.includes(type)) throw errorWithStatus('Unsupported notification type', 400);
  const preferences = await repo.updateNotificationPreference(workspaceId, type, enabled, actorUserId);
  await logActivity(workspaceId, makeActor(actorName, actorUserId, role || 'viewer'), 'assurance_notification_preference_updated', 'assurance_notification_preference', `${channel}:${type}`, type, `In-app notification preference ${enabled ? 'enabled' : 'disabled'}.`);
  return preferences;
}
