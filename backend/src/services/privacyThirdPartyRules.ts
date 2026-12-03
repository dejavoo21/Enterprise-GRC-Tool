import type { ThirdPartyPrivacyRecord } from '../types/privacy.js';

export class PrivacyThirdPartyValidationError extends Error {}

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
