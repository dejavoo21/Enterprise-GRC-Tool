import type { DpiaRecord, PrivacySeverity } from '../types/privacy.js';

export type DpiaApprovalStatus = 'draft' | 'in_review' | 'approved' | 'rejected';

export class PrivacyDpiaValidationError extends Error {}

type DpiaDraft = Pick<DpiaRecord, 'assessmentName' | 'owner' | 'purpose' | 'riskRating' | 'likelihood' | 'impact' | 'controls' | 'residualRisk' | 'approvalStatus' | 'reviewDate' | 'evidence' | 'linkedRiskIds' | 'linkedControlIds' | 'linkedAssetIds' | 'linkedAiSystemIds' | 'linkedVendorIds' | 'linkedEvidenceIds'>;
const RISK_RATINGS: PrivacySeverity[] = ['low', 'medium', 'high', 'critical'];

function boundedText(value: unknown, label: string, min: number, max: number): string {
  if (typeof value !== 'string') throw new PrivacyDpiaValidationError(`${label} must be between ${min} and ${max} characters.`);
  const normalized = value.trim();
  if (normalized.length < min || normalized.length > max) throw new PrivacyDpiaValidationError(`${label} must be between ${min} and ${max} characters.`);
  return normalized;
}

function boundedScore(value: unknown, label: string): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0 || value > 100) throw new PrivacyDpiaValidationError(`${label} must be a number from 0 to 100.`);
  return value;
}

function boundedList(value: unknown, label: string): string[] {
  if (!Array.isArray(value) || value.length > 100) throw new PrivacyDpiaValidationError(`${label} must contain at most 100 values.`);
  const normalized = value.map((item) => boundedText(item, `${label} value`, 1, 500));
  if (new Set(normalized).size !== normalized.length) throw new PrivacyDpiaValidationError(`${label} values must be unique.`);
  return normalized;
}

function isoTimestamp(value: unknown): string {
  const raw = typeof value === 'string' ? value.trim() : '';
  const pattern = /^\d{4}-\d{2}-\d{2}(?:T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?Z)?$/;
  const date = new Date(raw);
  if (!pattern.test(raw) || Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== raw.slice(0, 10)) throw new PrivacyDpiaValidationError('Review date must be a valid ISO date or UTC timestamp.');
  return date.toISOString();
}

export function normalizeDpiaDraft(input: Partial<DpiaRecord>): DpiaDraft {
  if (!RISK_RATINGS.includes(input.riskRating as PrivacySeverity)) throw new PrivacyDpiaValidationError('Unsupported DPIA risk rating.');
  if (input.approvalStatus !== undefined && input.approvalStatus !== 'draft') throw new PrivacyDpiaValidationError('New DPIAs must begin in draft status.');
  if (input.submittedBy || input.submittedAt || input.reviewedBy || input.reviewedAt || input.reviewNotes) throw new PrivacyDpiaValidationError('DPIA submission and review provenance is system-managed.');
  return {
    assessmentName: boundedText(input.assessmentName, 'Assessment name', 2, 200), owner: boundedText(input.owner, 'DPIA owner', 2, 200),
    purpose: boundedText(input.purpose, 'Assessment purpose', 2, 2000), riskRating: input.riskRating as PrivacySeverity,
    likelihood: boundedScore(input.likelihood, 'Likelihood'), impact: boundedScore(input.impact, 'Impact'), controls: boundedList(input.controls, 'Control notes'),
    residualRisk: boundedScore(input.residualRisk, 'Residual risk'), approvalStatus: 'draft', reviewDate: isoTimestamp(input.reviewDate), evidence: boundedList(input.evidence, 'Evidence notes'),
    linkedRiskIds: boundedList(input.linkedRiskIds, 'Risk links'), linkedControlIds: boundedList(input.linkedControlIds, 'Control links'), linkedAssetIds: boundedList(input.linkedAssetIds, 'Asset links'),
    linkedAiSystemIds: boundedList(input.linkedAiSystemIds, 'AI system links'), linkedVendorIds: boundedList(input.linkedVendorIds, 'Vendor links'), linkedEvidenceIds: boundedList(input.linkedEvidenceIds, 'Evidence links'),
  };
}

function ruleError(code: string, message: string): never {
  throw Object.assign(new Error(message), { code });
}

export function assertDpiaSubmission(status: DpiaApprovalStatus, linkedEvidenceIds: string[]): void {
  if (status !== 'draft' && status !== 'rejected') ruleError('INVALID_TRANSITION', 'Only draft or rejected DPIAs can be submitted.');
  if (!linkedEvidenceIds.length) ruleError('EVIDENCE_REQUIRED', 'At least one validated evidence record is required before DPIA submission.');
}

export function assertDpiaDecision(status: DpiaApprovalStatus, createdBy: string | undefined, reviewerId: string): void {
  if (status !== 'in_review') ruleError('INVALID_TRANSITION', 'Only DPIAs pending review can be approved or rejected.');
  if (!createdBy) ruleError('CREATOR_PROVENANCE_REQUIRED', 'DPIA decisions require recorded creator provenance.');
  if (createdBy === reviewerId) ruleError('SELF_APPROVAL', 'The DPIA creator cannot approve or reject their own assessment.');
}
