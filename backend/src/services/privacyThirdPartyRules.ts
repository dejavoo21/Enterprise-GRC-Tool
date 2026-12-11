import type { ThirdPartyPrivacyRecord } from '../types/privacy.js';

export class PrivacyThirdPartyValidationError extends Error {}

export type ThirdPartyPrivacyAssessmentAction = 'start' | 'complete';

export interface ThirdPartyPrivacyAssessmentDecision {
  nextStatus: 'in_progress' | 'complete';
  rationale: string;
  dpaStatus: 'healthy' | 'watch' | 'critical';
  complianceRating: number;
  contractClauses: string[];
  evidence: string[];
}

function boundedText(value: unknown, label: string, min: number, max: number): string {
  if (typeof value !== 'string') throw new PrivacyThirdPartyValidationError(`${label} must be between ${min} and ${max} characters.`);
  const normalized = value.trim();
  if (normalized.length < min || normalized.length > max) throw new PrivacyThirdPartyValidationError(`${label} must be between ${min} and ${max} characters.`);
  return normalized;
}

function boundedList(value: unknown, label: string, required: boolean): string[] {
  if (!Array.isArray(value)) throw new PrivacyThirdPartyValidationError(`${label} must be an array.`);
  const normalized = value.map((item) => boundedText(item, `${label} entry`, 1, 500));
  if ((required && normalized.length === 0) || normalized.length > 20 || new Set(normalized).size !== normalized.length) {
    throw new PrivacyThirdPartyValidationError(`${label} must contain ${required ? 'between 1 and 20' : 'no more than 20'} unique values.`);
  }
  return normalized;
}

export function normalizeThirdPartyPrivacyAssessment(
  currentStatus: string,
  action: ThirdPartyPrivacyAssessmentAction,
  input: { rationale?: unknown; dpaStatus?: unknown; complianceRating?: unknown; contractClauses?: unknown; evidence?: unknown },
): ThirdPartyPrivacyAssessmentDecision {
  if ((action === 'start' && currentStatus !== 'planned') || (action === 'complete' && currentStatus !== 'in_progress')) {
    throw new PrivacyThirdPartyValidationError(`Processor assessment cannot ${action} from ${currentStatus}.`);
  }
  const nextStatus = action === 'start' ? 'in_progress' : 'complete';
  const dpaStatus = String(input.dpaStatus || 'watch') as ThirdPartyPrivacyAssessmentDecision['dpaStatus'];
  if (!['healthy', 'watch', 'critical'].includes(dpaStatus)) throw new PrivacyThirdPartyValidationError('DPA posture must be healthy, watch, or critical.');
  const complianceRating = Number(input.complianceRating ?? 0);
  if (!Number.isFinite(complianceRating) || complianceRating < 0 || complianceRating > 100) throw new PrivacyThirdPartyValidationError('Compliance rating must be between 0 and 100.');
  const contractClauses = boundedList(input.contractClauses ?? [], 'Contract clauses', false);
  const evidence = boundedList(input.evidence ?? [], 'Evidence references', action === 'complete');
  if (action === 'complete' && dpaStatus === 'healthy' && contractClauses.length === 0) {
    throw new PrivacyThirdPartyValidationError('A healthy DPA posture requires at least one reviewed contract clause.');
  }
  return { nextStatus, rationale: boundedText(input.rationale, 'Assessment rationale', 10, 2000), dpaStatus, complianceRating, contractClauses, evidence };
}

type ThirdPartyIntake = Pick<
  ThirdPartyPrivacyRecord,
  | 'vendorName'
  | 'role'
  | 'privacyAssessmentStatus'
  | 'dataTransferRisk'
  | 'dpaStatus'
  | 'complianceRating'
  | 'privacyIncidentCount'
  | 'contractClauses'
>;

export function normalizeThirdPartyPrivacyIntake(input: Partial<ThirdPartyPrivacyRecord>): ThirdPartyIntake {
  if (typeof input.vendorName !== 'string' || input.vendorName.trim().length < 2 || input.vendorName.trim().length > 200) {
    throw new PrivacyThirdPartyValidationError('Vendor or processor name must be between 2 and 200 characters.');
  }
  if (input.role !== 'processor' && input.role !== 'subprocessor' && input.role !== 'controller') {
    throw new PrivacyThirdPartyValidationError('Unsupported third-party privacy role.');
  }
  if (!['low', 'medium', 'high', 'critical'].includes(String(input.dataTransferRisk))) {
    throw new PrivacyThirdPartyValidationError('Unsupported data transfer risk rating.');
  }
  if (
    input.privacyAssessmentStatus !== 'planned'
    || input.dpaStatus !== 'watch'
    || input.complianceRating !== 0
    || input.privacyIncidentCount !== 0
    || !Array.isArray(input.contractClauses)
    || input.contractClauses.length > 0
  ) {
    throw new PrivacyThirdPartyValidationError('New processor records must begin unassessed without inferred clauses, incidents, or compliance results.');
  }

  return {
    vendorName: input.vendorName.trim(),
    role: input.role,
    privacyAssessmentStatus: 'planned',
    dataTransferRisk: input.dataTransferRisk as ThirdPartyPrivacyRecord['dataTransferRisk'],
    dpaStatus: 'watch',
    complianceRating: 0,
    privacyIncidentCount: 0,
    contractClauses: [],
  };
}
