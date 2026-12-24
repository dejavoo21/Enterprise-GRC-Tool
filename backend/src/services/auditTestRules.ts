import type { AuditTestRecord } from '../types/auditManagement.js';

export class AuditTestValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'AuditTestValidationError';
  }
}

const fields = new Set(['engagementId','controlId','testObjective','testProcedure','testMethod','samplingApproach','sampleReference','evidence','notes']);
const methods = new Set(['document_review','interview','observation','walkthrough','inspection','reperformance','sampling']);
const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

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
  if (!Array.isArray(record.evidence) || record.evidence.length < 1 || record.evidence.length > 100 || record.evidence.some(id => typeof id !== 'string' || !id.trim())) throw new AuditTestValidationError('Evidence must contain between 1 and 100 valid references.');
  const evidence = [...new Set(record.evidence.map(id => String(id).trim().toLowerCase()))];
  if (evidence.length !== record.evidence.length) throw new AuditTestValidationError('Evidence references must be unique.');
  if (evidence.some(id => !uuidPattern.test(id))) throw new AuditTestValidationError('Evidence references must be canonical UUIDs.');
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

export function normalizeAuditTestExecution(input: unknown) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw new AuditTestValidationError('Audit test execution input must be an object.');
  const record=input as Record<string,unknown>;
  const unknown=Object.keys(record).filter(key=>!new Set(['testingResult','conclusion','rationale']).has(key));
  if(unknown.length)throw new AuditTestValidationError(`Unsupported execution fields: ${unknown.join(', ')}.`);
  if(!new Set(['pass','fail','exception','observation']).has(String(record.testingResult)))throw new AuditTestValidationError('Testing result is not supported.');
  const rationale=text(record.rationale,'Execution rationale',2000);
  if(rationale.length<10)throw new AuditTestValidationError('Execution rationale must be at least 10 characters.');
  const conclusion=text(record.conclusion,'Conclusion',4000);
  if(conclusion.length<10)throw new AuditTestValidationError('Conclusion must be at least 10 characters.');
  return {testingResult:record.testingResult as Exclude<AuditTestRecord['testingResult'],'not_tested'>,conclusion,rationale};
}

export function normalizeAuditTestDecision(input: unknown):{decision:'approved'|'rejected';rationale:string} {
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw new AuditTestValidationError('Audit test decision input must be an object.');
  const record=input as Record<string,unknown>;
  const unknown=Object.keys(record).filter(key=>!new Set(['decision','rationale']).has(key));
  if(unknown.length)throw new AuditTestValidationError(`Unsupported decision fields: ${unknown.join(', ')}.`);
  if(record.decision!=='approved'&&record.decision!=='rejected')throw new AuditTestValidationError('Decision must be approved or rejected.');
  const rationale=text(record.rationale,'Review rationale',2000);
  if(rationale.length<10)throw new AuditTestValidationError('Review rationale must be at least 10 characters.');
  return {decision:record.decision,rationale};
}

export function assertAuditTestExecution(status:AuditTestRecord['reviewStatus'],controlId:string|null,auditorUserId:string|null){
  if(!controlId||!auditorUserId)throw new AuditTestValidationError('Legacy fieldwork requires governed adoption before execution.');
  if(status!=='draft'&&status!=='rejected')throw new AuditTestValidationError('Only draft or rejected fieldwork can be submitted.');
}

export function assertAuditTestDecision(status:AuditTestRecord['reviewStatus'],executedByUserId:string|null,actorUserId:string){
  if(status!=='in_review')throw new AuditTestValidationError('The fieldwork test is not awaiting review.');
  if(!executedByUserId||executedByUserId===actorUserId)throw new AuditTestValidationError('A different authorised reviewer must decide this fieldwork test.');
}
