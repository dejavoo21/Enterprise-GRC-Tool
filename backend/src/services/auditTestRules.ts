import type { AuditTestRecord } from '../types/auditManagement.js';

export class AuditTestValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'AuditTestValidationError';
  }
}

const fields = new Set(['engagementId','controlId','testObjective','testProcedure','testMethod','samplingApproach','sampleReference','evidence','notes']);
const methods = new Set(['document_review','interview','observation','walkthrough','inspection','reperformance','sampling']);

function text(value: unknown, label: string, max: number, required = true) {
  if (value == null || value === '') {
    if (!required) return '';
    throw new AuditTestValidationError(`${label} is required.`);
  }
  if (typeof value !== 'string' || !value.trim()) throw new AuditTestValidationError(`${label} is required.`);
  const normalized = value.trim();
  if (normalized.length > max) throw new AuditTestValidationError(`${label} must be ${max} characters or fewer.`);
  return normalized;
}

export type AuditTestIntake = Pick<AuditTestRecord, 'engagementId'|'controlId'|'testObjective'|'testProcedure'|'testMethod'|'samplingApproach'|'sampleReference'|'evidence'|'notes'>;

export function normalizeAuditTestInput(input: unknown): AuditTestIntake {
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw new AuditTestValidationError('Audit test input must be an object.');
  const record = input as Record<string, unknown>;
  const unknown = Object.keys(record).filter(key => !fields.has(key));
  if (unknown.length) throw new AuditTestValidationError(`Unsupported audit test fields: ${unknown.join(', ')}.`);
  const testMethod = text(record.testMethod, 'Test method', 40);
  if (!methods.has(testMethod)) throw new AuditTestValidationError('Test method is not supported.');
  if (!Array.isArray(record.evidence) || record.evidence.length > 100 || record.evidence.some(id => typeof id !== 'string' || !id.trim())) throw new AuditTestValidationError('Evidence must contain no more than 100 valid references.');
  const evidence = [...new Set(record.evidence.map(id => String(id).trim()))];
  if (evidence.length !== record.evidence.length) throw new AuditTestValidationError('Evidence references must be unique.');
  return {
    engagementId: text(record.engagementId, 'Engagement', 128),
    controlId: text(record.controlId, 'Control', 128),
    testObjective: text(record.testObjective, 'Test objective', 2000),
    testProcedure: text(record.testProcedure, 'Test procedure', 4000),
    testMethod: testMethod as AuditTestRecord['testMethod'],
    samplingApproach: text(record.samplingApproach, 'Sampling approach', 2000),
    sampleReference: text(record.sampleReference, 'Sample reference', 500, false),
    evidence,
    notes: text(record.notes, 'Notes', 4000),
  };
}
