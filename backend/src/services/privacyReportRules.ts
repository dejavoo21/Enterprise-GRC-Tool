import type { PrivacyReportRecord, PrivacyReportType, PrivacySummary } from '../types/privacy.js';

export class PrivacyReportValidationError extends Error {}

type ReportSnapshot = Pick<
  PrivacyReportRecord,
  'reportType' | 'title' | 'status' | 'generatedBy' | 'summary' | 'generatedAt'
>;

const REPORT_TYPES: PrivacyReportType[] = [
  'gdpr_report',
  'popia_report',
  'iso27701_report',
  'privacy_risk_report',
  'dpia_report',
  'dsar_report',
  'data_governance_report',
  'board_privacy_pack',
  'executive_summary',
];

function boundedText(value: unknown, label: string, min: number, max: number): string {
  if (typeof value !== 'string') throw new PrivacyReportValidationError(`${label} must be between ${min} and ${max} characters.`);
  const normalized = value.trim();
  if (normalized.length < min || normalized.length > max) {
    throw new PrivacyReportValidationError(`${label} must be between ${min} and ${max} characters.`);
  }
  return normalized;
}

export function normalizePrivacyReportSnapshot(input: Partial<PrivacyReportRecord>, now = new Date()): ReportSnapshot {
  if (!REPORT_TYPES.includes(input.reportType as PrivacyReportType)) {
    throw new PrivacyReportValidationError('Unsupported privacy report type.');
  }
  if (input.status !== 'generated' || input.generatedAt !== undefined) {
    throw new PrivacyReportValidationError('New privacy reports are generated snapshots; approval, distribution, and generation time are server owned.');
  }
  if (!Array.isArray(input.summary) || input.summary.length < 1 || input.summary.length > 20) {
    throw new PrivacyReportValidationError('Privacy report summary must contain between 1 and 20 reviewed statements.');
  }
  if (Number.isNaN(now.getTime())) throw new PrivacyReportValidationError('Report generation time is unavailable.');
  return {
    reportType: input.reportType as PrivacyReportType,
    title: boundedText(input.title, 'Report title', 2, 200),
    status: 'generated',
    generatedBy: boundedText(input.generatedBy, 'Report generator', 2, 320),
    summary: input.summary.map((item) => boundedText(item, 'Report summary statement', 1, 1000)),
    generatedAt: now.toISOString(),
  };
}

export function buildPrivacyReportSummary(
  reportType: PrivacyReportType,
  state: { summary: PrivacySummary; compliancePrograms: readonly unknown[] },
): string[] {
  const compliance = state.summary.complianceScore === null
    ? `Privacy compliance is not assessed; ${state.compliancePrograms.length} recorded programs are in scope.`
    : `${state.summary.complianceScore}% privacy compliance across ${state.compliancePrograms.length} recorded programs.`;
  const retention = state.summary.retentionCompliance === null
    ? `${state.summary.dsarRequests} DSAR records; retention compliance is not assessed in the current workspace snapshot.`
    : `${state.summary.dsarRequests} DSAR records and ${state.summary.retentionCompliance}% retention compliance in the current workspace snapshot.`;

  return [
    compliance,
    `${state.summary.openDpias} open DPIAs, ${state.summary.openPrivacyRisks} open privacy risks, and ${state.summary.dataBreaches} open breach records.`,
    retention,
    `Report scope: ${reportType.replace(/_/g, ' ')}. No distribution or approval is implied.`,
  ];
}
