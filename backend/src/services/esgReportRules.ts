import type { EsgReportRecord, EsgReportType, EsgState } from '../types/esg.js';

export class EsgReportValidationError extends Error {}

export const ESG_REPORT_TYPES: EsgReportType[] = [
  'esg_report', 'sustainability_report', 'board_esg_report', 'carbon_report', 'supplier_esg_report',
  'csrd_report', 'issb_report', 'gri_report', 'executive_summary',
];

const TITLES: Record<EsgReportType, string> = {
  esg_report: 'Enterprise ESG Report', sustainability_report: 'Sustainability Report', board_esg_report: 'Board ESG Report',
  carbon_report: 'Carbon Accounting Report', supplier_esg_report: 'Supplier ESG Report', csrd_report: 'CSRD Readiness Report',
  issb_report: 'ISSB Disclosure Pack', gri_report: 'GRI Sustainability Report', executive_summary: 'Executive ESG Summary',
};

export function buildEsgReportSummary(reportType: EsgReportType, state: EsgState): string[] {
  if (reportType === 'carbon_report') {
    return [`${state.carbonRecords.length} carbon records total ${state.summary.carbonFootprint} tonnes CO2e.`, `${state.targets.length} sustainability targets are recorded.`];
  }
  if (reportType === 'supplier_esg_report') {
    return [`${state.suppliers.length} supplier ESG reviews are recorded.`, `The recorded supplier ESG average is ${state.summary.supplierEsgRating}%.`];
  }
  const common = [
    `${state.risks.length} ESG risks and ${state.targets.length} sustainability targets are recorded in this workspace.`,
    `${state.incidents.length} ESG incidents and ${state.audits.length} ESG audit plans are recorded.`,
  ];
  if (reportType === 'csrd_report' || reportType === 'issb_report' || reportType === 'gri_report') {
    return [`${state.compliancePrograms.length} ESG compliance programmes are recorded.`, `${state.evidence.length} ESG evidence metadata records are recorded.`, ...common];
  }
  return [...common, `${state.compliancePrograms.length} ESG compliance programmes and ${state.evidence.length} evidence metadata records are recorded.`];
}

export function normalizeEsgReportSnapshot(input: Partial<EsgReportRecord>) {
  if (input.id !== undefined || input.workspaceId !== undefined || input.title !== undefined || input.status !== undefined || input.generatedAt !== undefined) {
    throw new EsgReportValidationError('ESG report identity, title, status and generation time are server managed.');
  }
  if (!ESG_REPORT_TYPES.includes(input.reportType as EsgReportType)) throw new EsgReportValidationError('Unsupported ESG report type.');
  const generatedBy = typeof input.generatedBy === 'string' ? input.generatedBy.trim() : '';
  if (generatedBy.length < 2 || generatedBy.length > 320) throw new EsgReportValidationError('Report generator must be between 2 and 320 characters.');
  if (!Array.isArray(input.summary) || input.summary.length < 1 || input.summary.length > 20) throw new EsgReportValidationError('Report summary must contain 1 to 20 factual statements.');
  const summary = input.summary.map((item) => {
    if (typeof item !== 'string' || item.trim().length < 2 || item.trim().length > 500) throw new EsgReportValidationError('Each report summary statement must be between 2 and 500 characters.');
    return item.trim();
  });
  const reportType = input.reportType as EsgReportType;
  return { reportType, title: TITLES[reportType], status: 'generated' as const, generatedBy, summary };
}
