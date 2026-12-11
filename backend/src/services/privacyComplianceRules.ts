import type { PrivacyComplianceProgramRecord } from '../types/privacy.js';

export class PrivacyComplianceValidationError extends Error {}

export interface PrivacyComplianceAssessmentInput {
  frameworkCode?: unknown;
  frameworkName?: unknown;
  score?: unknown;
  targetScore?: unknown;
  gapCount?: unknown;
  evidenceCoveragePercent?: unknown;
  riskExposureScore?: unknown;
  controlCoveragePercent?: unknown;
  readinessPercent?: unknown;
  rationale?: unknown;
  evidence?: unknown;
}

const boundedText = (value: unknown, label: string, min: number, max: number) => {
  const text = typeof value === 'string' ? value.trim() : '';
  if (text.length < min || text.length > max) throw new PrivacyComplianceValidationError(`${label} must be between ${min} and ${max} characters.`);
  return text;
};

const percentage = (value: unknown, label: string) => {
  const number = Number(value);
  if (!Number.isFinite(number) || number < 0 || number > 100) throw new PrivacyComplianceValidationError(`${label} must be from 0 to 100.`);
  return Math.round(number * 100) / 100;
};

const evidenceReferences = (value: unknown) => {
  if (!Array.isArray(value)) throw new PrivacyComplianceValidationError('Assessment evidence must be a list.');
  const evidence = [...new Set(value.map((item) => String(item).trim()).filter(Boolean))];
  if (evidence.length < 1 || evidence.length > 20 || evidence.some((item) => item.length > 500)) {
    throw new PrivacyComplianceValidationError('Assessment evidence must contain between 1 and 20 bounded references.');
  }
  return evidence;
};

export function normalizePrivacyComplianceAssessment(input: PrivacyComplianceAssessmentInput) {
  const frameworkCode = boundedText(input.frameworkCode, 'Framework code', 2, 80).toUpperCase().replace(/\s+/g, '_');
  if (!/^[A-Z0-9][A-Z0-9._-]*$/.test(frameworkCode)) throw new PrivacyComplianceValidationError('Framework code contains unsupported characters.');
  const score = percentage(input.score, 'Compliance score');
  const targetScore = percentage(input.targetScore, 'Target score');
  const gapCount = Number(input.gapCount);
  if (!Number.isInteger(gapCount) || gapCount < 0 || gapCount > 100000) throw new PrivacyComplianceValidationError('Gap count must be an integer from 0 to 100000.');
  const status: PrivacyComplianceProgramRecord['status'] = score >= targetScore && gapCount === 0 ? 'healthy' : score < Math.max(0, targetScore - 20) ? 'critical' : 'watch';

  return {
    frameworkCode,
    frameworkName: boundedText(input.frameworkName, 'Framework name', 2, 200),
    score,
    targetScore,
    gapCount,
    evidenceCoveragePercent: percentage(input.evidenceCoveragePercent, 'Evidence coverage'),
    riskExposureScore: percentage(input.riskExposureScore, 'Risk exposure score'),
    controlCoveragePercent: percentage(input.controlCoveragePercent, 'Control coverage'),
    readinessPercent: percentage(input.readinessPercent, 'Readiness'),
    status,
    rationale: boundedText(input.rationale, 'Assessment rationale', 10, 2000),
    evidence: evidenceReferences(input.evidence),
  };
}
