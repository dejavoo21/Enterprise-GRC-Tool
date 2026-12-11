import type { DataLineageRecord } from '../types/privacy.js';

export class PrivacyLineageValidationError extends Error {}

export type DataLineageContext = Pick<DataLineageRecord, 'lineageName' | 'source' | 'transformation' | 'processing' | 'storage' | 'sharing' | 'retention' | 'disposal'>;

function boundedText(value: unknown, label: string, min = 2, max = 2000): string {
  const text = typeof value === 'string' ? value.trim() : '';
  if (text.length < min || text.length > max) throw new PrivacyLineageValidationError(`${label} must be between ${min} and ${max} characters.`);
  return text;
}

function normalizeContext(input: Partial<DataLineageRecord>): DataLineageContext {
  return {
    lineageName: boundedText(input.lineageName, 'Lineage name', 2, 200),
    source: boundedText(input.source, 'Source'),
    transformation: boundedText(input.transformation, 'Transformation'),
    processing: boundedText(input.processing, 'Processing'),
    storage: boundedText(input.storage, 'Storage'),
    sharing: boundedText(input.sharing, 'Sharing'),
    retention: boundedText(input.retention, 'Retention'),
    disposal: boundedText(input.disposal, 'Disposal'),
  };
}

function evidenceReferences(value: unknown): string[] {
  if (!Array.isArray(value)) throw new PrivacyLineageValidationError('Lineage review evidence must be a list.');
  const evidence = [...new Set(value.map((item) => String(item).trim()).filter(Boolean))];
  if (evidence.length < 1 || evidence.length > 20 || evidence.some((item) => item.length > 500)) {
    throw new PrivacyLineageValidationError('Lineage review requires between one and 20 bounded evidence references.');
  }
  return evidence;
}

export function normalizeDataLineageIntake(input: Partial<DataLineageRecord>): DataLineageContext {
  return normalizeContext(input);
}

export function normalizeDataLineageReview(input: Partial<DataLineageRecord> & { rationale?: unknown; evidence?: unknown }) {
  return {
    ...normalizeContext(input),
    rationale: boundedText(input.rationale, 'Lineage review rationale', 10, 2000),
    evidence: evidenceReferences(input.evidence),
  };
}
