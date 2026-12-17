import type { AuditWorkpaperRecord } from '../types/auditManagement.js';

export class AuditWorkpaperValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'AuditWorkpaperValidationError';
  }
}

const allowedFields = new Set([
  'engagementId',
  'title',
  'testingProcedures',
  'samplingNotes',
  'evidenceCollection',
  'notes',
  'observations',
  'versionTag',
]);

function boundedString(value: unknown, label: string, maxLength: number) {
  if (typeof value !== 'string' || !value.trim()) throw new AuditWorkpaperValidationError(`${label} is required.`);
  const normalized = value.trim();
  if (normalized.length > maxLength) throw new AuditWorkpaperValidationError(`${label} must be ${maxLength} characters or fewer.`);
  return normalized;
}

function boundedList(value: unknown, label: string) {
  if (value === undefined) return [];
  if (!Array.isArray(value) || value.length > 100) throw new AuditWorkpaperValidationError(`${label} must contain no more than 100 text entries.`);
  const normalized = value.map((item) => boundedString(item, `${label} entry`, 500));
  if (new Set(normalized).size !== normalized.length) throw new AuditWorkpaperValidationError(`${label} must not contain duplicate entries.`);
  return normalized;
}

export function normalizeAuditWorkpaperInput(input: unknown): Partial<AuditWorkpaperRecord> {
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw new AuditWorkpaperValidationError('Workpaper input must be an object.');
  const record = input as Record<string, unknown>;
  const unknownFields = Object.keys(record).filter((field) => !allowedFields.has(field));
  if (unknownFields.length) throw new AuditWorkpaperValidationError(`Unsupported workpaper fields: ${unknownFields.join(', ')}.`);

  const versionTag = boundedString(record.versionTag, 'Version', 40);
  if (!/^[A-Za-z0-9][A-Za-z0-9._-]*$/.test(versionTag)) throw new AuditWorkpaperValidationError('Version may contain only letters, numbers, periods, underscores and hyphens.');

  return {
    engagementId: boundedString(record.engagementId, 'Engagement', 128),
    title: boundedString(record.title, 'Title', 300),
    testingProcedures: boundedList(record.testingProcedures, 'Testing procedures'),
    samplingNotes: boundedString(record.samplingNotes, 'Sampling notes', 4000),
    evidenceCollection: boundedList(record.evidenceCollection, 'Evidence references'),
    notes: boundedString(record.notes, 'Notes', 4000),
    observations: boundedList(record.observations, 'Observations'),
    attachments: [],
    reviewerSignoff: null,
    versionTag,
  };
}

export function normalizeWorkpaperReviewRationale(value: unknown) {
  const rationale = boundedString(value, 'Review rationale', 2000);
  if (rationale.length < 10) throw new AuditWorkpaperValidationError('Review rationale must be at least 10 characters.');
  return rationale;
}

export function assertWorkpaperSubmission(status: AuditWorkpaperRecord['reviewStatus'], createdByUserId: string | null) {
  if (status !== 'draft' && status !== 'rejected') throw new AuditWorkpaperValidationError('Only draft or rejected workpapers can be submitted for review.');
  if (!createdByUserId) throw new AuditWorkpaperValidationError('Legacy workpapers require governed adoption before review submission.');
}

export function assertWorkpaperDecision(status: AuditWorkpaperRecord['reviewStatus'], submittedByUserId: string | null, actorUserId: string) {
  if (status !== 'in_review') throw new AuditWorkpaperValidationError('The workpaper is not awaiting review.');
  if (!submittedByUserId || submittedByUserId === actorUserId) throw new AuditWorkpaperValidationError('A different authorised reviewer must decide this workpaper.');
}
