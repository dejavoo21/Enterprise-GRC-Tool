import type { DataTransferRecord } from '../types/privacy.js';

export class PrivacyTransferDecisionValidationError extends Error {}

export type PrivacyTransferDecisionAction = 'approve' | 'reject';

export interface PrivacyTransferDecision {
  reviewStatus: 'approved' | 'rejected';
  rationale: string;
  evidence: string[];
}

function boundedRationale(value: unknown): string {
  const rationale = typeof value === 'string' ? value.trim() : '';
  if (rationale.length < 10 || rationale.length > 2000) {
    throw new PrivacyTransferDecisionValidationError('Transfer decision rationale must be between 10 and 2000 characters.');
  }
  return rationale;
}

function evidenceReferences(value: unknown): string[] {
  if (!Array.isArray(value)) throw new PrivacyTransferDecisionValidationError('Transfer decision evidence must be a list.');
  const evidence = [...new Set(value.map((item) => String(item).trim()).filter(Boolean))];
  if (evidence.length < 1 || evidence.length > 20 || evidence.some((item) => item.length > 500)) {
    throw new PrivacyTransferDecisionValidationError('Provide between 1 and 20 bounded evidence references.');
  }
  return evidence;
}

export function normalizePrivacyTransferDecision(
  current: DataTransferRecord,
  action: PrivacyTransferDecisionAction,
  input: { rationale?: unknown; evidence?: unknown },
): PrivacyTransferDecision {
  if (current.reviewStatus !== 'pending_review') {
    throw new PrivacyTransferDecisionValidationError('Only a pending transfer may receive a review decision.');
  }
  if (action !== 'approve' && action !== 'reject') {
    throw new PrivacyTransferDecisionValidationError('Unsupported transfer review decision.');
  }
  return {
    reviewStatus: action === 'approve' ? 'approved' : 'rejected',
    rationale: boundedRationale(input.rationale),
    evidence: evidenceReferences(input.evidence),
  };
}
