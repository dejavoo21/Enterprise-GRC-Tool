export const SUPPLIER_STATUSES = ['onboarding', 'pending_approval', 'active', 'suspended', 'offboarded', 'archived'] as const;
export type SupplierStatus = typeof SUPPLIER_STATUSES[number];

export const ASSESSMENT_STATUSES = ['draft', 'not_started', 'in_progress', 'pending_review', 'submitted', 'under_review', 'completed', 'approved', 'approved_with_conditions', 'rejected', 'expired'] as const;
export type SupplierAssessmentStatus = typeof ASSESSMENT_STATUSES[number];

export const CONTRACT_STATUSES = ['draft', 'pending_review', 'under_review', 'approved', 'active', 'renewal_due', 'expired', 'terminated', 'archived'] as const;
export type SupplierContractStatus = typeof CONTRACT_STATUSES[number];

export const QUESTIONNAIRE_STATUSES = ['draft', 'sent', 'in_progress', 'submitted', 'reviewed'] as const;
export type SupplierQuestionnaireStatus = typeof QUESTIONNAIRE_STATUSES[number];

export const SUPPLIER_INCIDENT_STATUSES = ['open', 'investigating', 'mitigating', 'resolved', 'closed'] as const;
export type SupplierIncidentStatus = typeof SUPPLIER_INCIDENT_STATUSES[number];

const supplierTransitions: Record<SupplierStatus, readonly SupplierStatus[]> = {
  onboarding: ['pending_approval', 'archived'],
  pending_approval: ['active', 'onboarding', 'archived'],
  active: ['suspended', 'offboarded'],
  suspended: ['active', 'offboarded'],
  offboarded: ['archived'],
  archived: [],
};

const assessmentTransitions: Record<SupplierAssessmentStatus, readonly SupplierAssessmentStatus[]> = {
  draft: ['in_progress'],
  not_started: ['in_progress'],
  in_progress: ['submitted'],
  pending_review: ['under_review'],
  submitted: ['under_review'],
  under_review: ['approved', 'approved_with_conditions', 'rejected'],
  completed: ['expired'],
  approved: ['expired'],
  approved_with_conditions: ['expired'],
  rejected: ['in_progress'],
  expired: ['in_progress'],
};

const contractTransitions: Record<SupplierContractStatus, readonly SupplierContractStatus[]> = {
  draft: ['under_review', 'archived'],
  pending_review: ['approved', 'draft', 'terminated'],
  under_review: ['approved', 'draft', 'terminated'],
  approved: ['active', 'terminated'],
  active: ['renewal_due', 'expired', 'terminated'],
  renewal_due: ['under_review', 'expired', 'terminated'],
  expired: ['under_review', 'terminated', 'archived'],
  terminated: ['archived'],
  archived: [],
};

const questionnaireTransitions: Record<SupplierQuestionnaireStatus, readonly SupplierQuestionnaireStatus[]> = {
  draft: ['sent'],
  sent: ['in_progress'],
  in_progress: ['submitted'],
  submitted: ['reviewed', 'in_progress'],
  reviewed: [],
};

const incidentTransitions: Record<SupplierIncidentStatus, readonly SupplierIncidentStatus[]> = {
  open: ['investigating'],
  investigating: ['mitigating'],
  mitigating: ['resolved'],
  resolved: ['closed', 'investigating'],
  closed: [],
};

export class SupplierLifecycleError extends Error {
  code: string;
  constructor(code: string, message: string) { super(message); this.code = code; }
}

export function validateSupplierLifecycleReason(reason: unknown) {
  const value = typeof reason === 'string' ? reason.trim() : '';
  if (value.length < 10) return 'A substantive lifecycle rationale of at least 10 characters is required.';
  if (value.length > 1000) return 'Lifecycle rationale must be 1000 characters or fewer.';
  return null;
}

export function validateSupplierRecordInput(input: Record<string, unknown>, partial = false) {
  for (const [label, key] of [['Supplier name', 'name'], ['Category', 'category'], ['Owner', 'owner']] as const) {
    const raw = input[key];
    if (raw === undefined && partial) continue;
    if (typeof raw !== 'string' || !raw.trim()) return `${label} is required.`;
    if (raw.trim().length > 200) return `${label} must be 200 characters or fewer.`;
  }
  if (input.riskLevel !== undefined || !partial) {
    if (!['low', 'medium', 'high', 'critical'].includes(String(input.riskLevel))) return 'Risk level must be low, medium, high or critical.';
  }
  if (input.nextReviewDate !== undefined || !partial) {
    const raw = input.nextReviewDate;
    if (typeof raw !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(raw)) return 'Next review date must be a valid ISO date.';
    const timestamp = Date.parse(`${raw}T00:00:00Z`);
    if (Number.isNaN(timestamp) || new Date(timestamp).toISOString().slice(0, 10) !== raw) return 'Next review date must be a valid ISO date.';
  }
  if (input.hasDPA !== undefined && typeof input.hasDPA !== 'boolean') return 'DPA status must be true or false.';
  for (const [label, key] of [['Regions', 'regions'], ['Data types processed', 'dataTypesProcessed'], ['Business locations', 'businessLocations']] as const) {
    const raw = input[key];
    if (raw === undefined) continue;
    if (!Array.isArray(raw)) return `${label} must be an array.`;
    if (raw.length > 100) return `${label} must contain 100 entries or fewer.`;
    if (raw.some(value => typeof value !== 'string' || !value.trim() || value.trim().length > 200)) return `${label} must contain valid values.`;
  }
  for (const [label, key] of [['Business service', 'businessService'], ['Criticality', 'criticality'], ['Information access', 'informationAccess'], ['Onboarding status', 'onboardingStatus'], ['Due diligence status', 'dueDiligenceStatus']] as const) {
    const raw = input[key];
    if (raw === undefined || raw === null) continue;
    if (typeof raw !== 'string') return `${label} must be text.`;
    if (raw.trim().length > 200) return `${label} must be 200 characters or fewer.`;
  }
  return null;
}

function isIsoDate(value: unknown): value is string {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const timestamp = Date.parse(`${value}T00:00:00Z`);
  return !Number.isNaN(timestamp) && new Date(timestamp).toISOString().slice(0, 10) === value;
}

export function validateContractRecordInput(input: Record<string, unknown>, partial = false) {
  for (const [label, key] of [['Supplier', 'vendorId'], ['Contract name', 'contractName']] as const) {
    const raw = input[key];
    if (raw === undefined && partial) continue;
    if (typeof raw !== 'string' || !raw.trim()) return `${label} is required.`;
    if (raw.trim().length > 200) return `${label} must be 200 characters or fewer.`;
  }
  if (input.contractType !== undefined && !['msa', 'dpa', 'nda', 'sla', 'sow', 'amendment'].includes(String(input.contractType))) return 'Contract type is invalid.';
  if (input.renewalType !== undefined && !['auto', 'manual', 'none'].includes(String(input.renewalType))) return 'Renewal type is invalid.';
  for (const [label, key] of [['Effective date', 'effectiveDate'], ['Expiration date', 'expirationDate'], ['Renewal date', 'renewalDate']] as const) {
    const raw = input[key];
    if (raw !== undefined && raw !== null && raw !== '' && !isIsoDate(raw)) return `${label} must be a valid ISO date.`;
  }
  if (isIsoDate(input.effectiveDate) && isIsoDate(input.expirationDate) && input.expirationDate < input.effectiveDate) return 'Expiration date cannot be before the effective date.';
  if (input.renewalNoticeDays !== undefined) {
    const days = input.renewalNoticeDays;
    if (typeof days !== 'number' || !Number.isInteger(days) || days < 0 || days > 3650) return 'Renewal notice days must be an integer between 0 and 3650.';
  }
  if (input.contractValue !== undefined && input.contractValue !== null) {
    const value = input.contractValue;
    if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) return 'Contract value must be a non-negative number.';
  }
  if (input.currency !== undefined && (typeof input.currency !== 'string' || !/^[A-Za-z]{3}$/.test(input.currency.trim()))) return 'Currency must be a three-letter code.';
  if (input.keyTerms !== undefined) {
    const terms = input.keyTerms;
    if (!terms || typeof terms !== 'object' || Array.isArray(terms) || Object.getPrototypeOf(terms) !== Object.prototype) return 'Key terms must be an object.';
    try {
      if (JSON.stringify(terms).length > 20_000) return 'Key terms must be 20000 characters or fewer.';
    } catch {
      return 'Key terms must be valid JSON.';
    }
  }
  if (input.documentUrl !== undefined && input.documentUrl !== null && input.documentUrl !== '') {
    if (typeof input.documentUrl !== 'string' || !/^https?:\/\//i.test(input.documentUrl.trim()) || input.documentUrl.trim().length > 2000) return 'Document URL must be a valid HTTP(S) reference.';
  }
  for (const [label, key, limit] of [
    ['Contract owner', 'contractOwner', 200], ['Related business service', 'relatedBusinessService', 500],
    ['Security obligations', 'securityObligations', 5000], ['Data protection obligations', 'dataProtectionObligations', 5000],
    ['SLA requirements', 'slaRequirements', 5000], ['Audit rights', 'auditRights', 5000],
    ['Termination provisions', 'terminationProvisions', 5000], ['Exit requirements', 'exitRequirements', 5000],
    ['Notes', 'notes', 5000], ['Renewal decision', 'renewalDecision', 1000],
  ] as const) {
    const raw = input[key];
    if (raw === undefined || raw === null) continue;
    if (typeof raw !== 'string') return `${label} must be text.`;
    if (raw.trim().length > limit) return `${label} must be ${limit} characters or fewer.`;
  }
  return null;
}

export function validateAssessmentRecordInput(input: Record<string, unknown>, partial = false) {
  const vendorId = input.vendorId;
  if (!(partial && vendorId === undefined) && (typeof vendorId !== 'string' || !vendorId.trim() || vendorId.trim().length > 200)) return 'Supplier is required.';
  if (input.assessmentType !== undefined && !['initial', 'periodic', 'triggered'].includes(String(input.assessmentType))) return 'Assessment type is invalid.';
  if (input.riskTier !== undefined && input.riskTier !== null && !['critical', 'high', 'medium', 'low'].includes(String(input.riskTier))) return 'Risk tier is invalid.';
  for (const [label, key] of [['Due date', 'dueDate'], ['Completed date', 'completedDate'], ['Next review date', 'nextReviewDate']] as const) {
    const raw = input[key];
    if (raw !== undefined && raw !== null && raw !== '' && !isIsoDate(raw)) return `${label} must be a valid ISO date.`;
  }
  for (const [label, key] of [['Inherent risk score', 'inherentRiskScore'], ['Residual risk score', 'residualRiskScore'], ['Target risk score', 'targetRiskScore']] as const) {
    const raw = input[key];
    if (raw === undefined || raw === null) continue;
    if (typeof raw !== 'number' || !Number.isInteger(raw) || raw < 0 || raw > 100) return `${label} must be an integer between 0 and 100.`;
  }
  if (input.notes !== undefined && input.notes !== null && (typeof input.notes !== 'string' || input.notes.trim().length > 5000)) return 'Notes must be text of 5000 characters or fewer.';
  for (const [label, key] of [['Evidence requirements', 'evidenceRequirements'], ['Evidence references', 'evidenceReferences']] as const) {
    const raw = input[key];
    if (raw === undefined || raw === null) continue;
    if (!Array.isArray(raw) || raw.length > 100 || raw.some(value => typeof value !== 'string' || !value.trim() || value.trim().length > 500)) return `${label} must contain 100 valid entries or fewer.`;
  }
  for (const [label, key, arrayRequired] of [['Findings', 'findings', true], ['Remediation actions', 'remediationActions', true], ['Configuration', 'configuration', false]] as const) {
    const raw = input[key];
    if (raw === undefined || raw === null) continue;
    if (arrayRequired ? !Array.isArray(raw) : (typeof raw !== 'object' || Array.isArray(raw))) return `${label} has an invalid structure.`;
    try {
      if (JSON.stringify(raw).length > 50_000) return `${label} must be 50000 characters or fewer.`;
    } catch {
      return `${label} must be valid JSON.`;
    }
  }
  return null;
}

export function validateSubprocessorRecordInput(input: Record<string, unknown>, partial = false) {
  for (const [label, key] of [['Supplier', 'vendorId'], ['Subprocessor name', 'name']] as const) {
    const raw = input[key];
    if (raw === undefined && partial) continue;
    if (typeof raw !== 'string' || !raw.trim()) return `${label} is required.`;
    if (raw.trim().length > 200) return `${label} must be 200 characters or fewer.`;
  }
  if (input.dataAccess !== undefined && !['none', 'limited', 'full'].includes(String(input.dataAccess))) return 'Data access is invalid.';
  if (input.riskTier !== undefined && !['critical', 'high', 'medium', 'low'].includes(String(input.riskTier))) return 'Risk tier is invalid.';
  if (input.status !== undefined && !['active', 'inactive', 'pending_review'].includes(String(input.status))) return 'Subprocessor status is invalid.';
  for (const [label, key] of [['Contract end date', 'contractEndDate'], ['Last reviewed date', 'lastReviewed']] as const) {
    const raw = input[key];
    if (raw !== undefined && raw !== null && raw !== '' && !isIsoDate(raw)) return `${label} must be a valid ISO date.`;
  }
  if (input.dataTypes !== undefined) {
    const values = input.dataTypes;
    if (!Array.isArray(values) || values.length > 100 || values.some(value => typeof value !== 'string' || !value.trim() || value.trim().length > 200)) return 'Data types must contain 100 valid entries or fewer.';
  }
  for (const [label, key, limit] of [['Description', 'description', 5000], ['Service type', 'serviceType', 200], ['Location', 'location', 200], ['Notes', 'notes', 5000]] as const) {
    const raw = input[key];
    if (raw === undefined || raw === null) continue;
    if (typeof raw !== 'string') return `${label} must be text.`;
    if (raw.trim().length > limit) return `${label} must be ${limit} characters or fewer.`;
  }
  return null;
}

export type SupplierSubprocessorStatus = 'active' | 'inactive' | 'pending_review';

const SUBPROCESSOR_TRANSITIONS: Record<SupplierSubprocessorStatus, SupplierSubprocessorStatus[]> = {
  active: ['pending_review', 'inactive'],
  pending_review: ['active', 'inactive'],
  inactive: ['pending_review'],
};

export function assertSubprocessorTransition(current: SupplierSubprocessorStatus, next: SupplierSubprocessorStatus) {
  if (!SUBPROCESSOR_TRANSITIONS[current]?.includes(next)) {
    throw new Error(`Subprocessor cannot move from ${current} to ${next}.`);
  }
}

export function validateQuestionnaireRecordInput(input: Record<string, unknown>, partial = false) {
  const name = input.name;
  if (!(partial && name === undefined) && (typeof name !== 'string' || !name.trim())) return 'Questionnaire name is required.';
  if (typeof name === 'string' && name.trim().length > 200) return 'Questionnaire name must be 200 characters or fewer.';
  if (input.description !== undefined && input.description !== null && (typeof input.description !== 'string' || input.description.trim().length > 5000)) return 'Description must be text of 5000 characters or fewer.';
  if (input.questionnaireType !== undefined && !['security', 'privacy', 'compliance', 'financial', 'operational'].includes(String(input.questionnaireType))) return 'Questionnaire type is invalid.';
  if (input.isTemplate !== undefined && typeof input.isTemplate !== 'boolean') return 'Template status must be true or false.';
  if (input.dueDate !== undefined && input.dueDate !== null && input.dueDate !== '' && !isIsoDate(input.dueDate)) return 'Due date must be a valid ISO date.';
  for (const [label, key] of [['Supplier', 'vendorId'], ['Assessment', 'assessmentId']] as const) {
    const raw = input[key];
    if (raw !== undefined && raw !== null && (typeof raw !== 'string' || !raw.trim() || raw.trim().length > 200)) return `${label} reference is invalid.`;
  }
  if (!partial) {
    if (input.isTemplate === true && (input.vendorId || input.assessmentId)) return 'Templates cannot be assigned to a supplier or assessment.';
    if (input.isTemplate !== true && !input.vendorId) return 'A supplier is required for a non-template questionnaire.';
  }
  return null;
}

export function validateQuestionnaireQuestionInput(input: Record<string, unknown>) {
  for (const [label, key, limit] of [['Questionnaire', 'questionnaireId', 200], ['Category', 'category', 200], ['Question text', 'questionText', 5000]] as const) {
    const raw = input[key];
    if (typeof raw !== 'string' || !raw.trim()) return `${label} is required.`;
    if (raw.trim().length > limit) return `${label} must be ${limit} characters or fewer.`;
  }
  const questionType = input.questionType ?? 'text';
  if (!['text', 'yes_no', 'multiple_choice', 'file_upload', 'rating'].includes(String(questionType))) return 'Question type is invalid.';
  if (input.isRequired !== undefined && typeof input.isRequired !== 'boolean') return 'Required status must be true or false.';
  const weight = input.weight ?? 1;
  if (typeof weight !== 'number' || !Number.isInteger(weight) || weight < 1 || weight > 100) return 'Question weight must be an integer between 1 and 100.';
  const displayOrder = input.displayOrder ?? 0;
  if (typeof displayOrder !== 'number' || !Number.isInteger(displayOrder) || displayOrder < 0 || displayOrder > 10_000) return 'Display order must be an integer between 0 and 10000.';
  if (input.riskIfNegative !== undefined && !['high', 'medium', 'low'].includes(String(input.riskIfNegative))) return 'Negative-answer risk is invalid.';
  if (input.options !== undefined) {
    const options = input.options;
    if (!Array.isArray(options) || options.length > 100 || options.some(value => typeof value !== 'string' || !value.trim() || value.trim().length > 500)) return 'Question options must contain 100 valid entries or fewer.';
    if (questionType !== 'multiple_choice') return 'Options are only supported for multiple-choice questions.';
  }
  if (questionType === 'multiple_choice' && (!Array.isArray(input.options) || new Set(input.options.map(value => typeof value === 'string' ? value.trim() : value)).size < 2)) return 'Multiple-choice questions require at least two distinct options.';
  if (input.guidance !== undefined && input.guidance !== null && (typeof input.guidance !== 'string' || input.guidance.trim().length > 5000)) return 'Guidance must be text of 5000 characters or fewer.';
  return null;
}

export function validateQuestionnaireResponseInput(input: Record<string, unknown>) {
  if (typeof input.questionId !== 'string' || !input.questionId.trim() || input.questionId.trim().length > 200) return 'Question reference is required.';
  if (input.responseText !== undefined && input.responseText !== null && typeof input.responseText !== 'string') return 'Response text must be text.';
  if (typeof input.responseText === 'string' && input.responseText.trim().length > 10_000) return 'Questionnaire responses must be 10000 characters or fewer.';
  if (input.responseValue !== undefined && input.responseValue !== null) {
    const value = input.responseValue;
    if (typeof value !== 'object' || Array.isArray(value) || Object.getPrototypeOf(value) !== Object.prototype) return 'Structured response must be an object.';
    try {
      if (JSON.stringify(value).length > 50_000) return 'Structured response must be 50000 characters or fewer.';
    } catch {
      return 'Structured response must be valid JSON.';
    }
  }
  if (input.fileUrl !== undefined && input.fileUrl !== null && input.fileUrl !== '') {
    if (typeof input.fileUrl !== 'string' || input.fileUrl.trim().length > 2000) return 'Attachment reference must be a valid HTTP(S) location.';
    try {
      const url = new URL(input.fileUrl.trim());
      if (!['http:', 'https:'].includes(url.protocol)) return 'Attachment reference must be a valid HTTP(S) location.';
    } catch {
      return 'Attachment reference must be a valid HTTP(S) location.';
    }
  }
  const hasText = typeof input.responseText === 'string' && Boolean(input.responseText.trim());
  if (!hasText && input.responseValue == null && !input.fileUrl) return 'A questionnaire response is required.';
  return null;
}

export function validateSupplierIncidentInput(input: Record<string, unknown>, partial = false) {
  for (const [label, key] of [['Supplier', 'vendorId'], ['Incident title', 'title']] as const) {
    const raw = input[key];
    if (raw === undefined && partial) continue;
    if (typeof raw !== 'string' || !raw.trim()) return `${label} is required.`;
    if (raw.trim().length > 200) return `${label} must be 200 characters or fewer.`;
  }
  if (!(partial && input.incidentType === undefined) && !['security_breach', 'service_outage', 'compliance_violation', 'data_loss'].includes(String(input.incidentType))) return 'Incident type is invalid.';
  if (input.severity !== undefined && !['critical', 'high', 'medium', 'low'].includes(String(input.severity))) return 'Incident severity is invalid.';
  if (input.dataAffected !== undefined && typeof input.dataAffected !== 'boolean') return 'Data affected must be true or false.';
  if (input.recordsAffected !== undefined && input.recordsAffected !== null) {
    const count = input.recordsAffected;
    if (typeof count !== 'number' || !Number.isSafeInteger(count) || count < 0) return 'Records affected must be a non-negative integer.';
  }
  for (const [label, key] of [['Occurred at', 'occurredAt'], ['Detected at', 'detectedAt']] as const) {
    const raw = input[key];
    if (raw !== undefined && raw !== null && raw !== '' && (typeof raw !== 'string' || Number.isNaN(Date.parse(raw)))) return `${label} must be a valid timestamp.`;
  }
  if (typeof input.occurredAt === 'string' && typeof input.detectedAt === 'string' && Date.parse(input.detectedAt) < Date.parse(input.occurredAt)) return 'Detected time cannot be before the incident occurred.';
  if (input.dataTypesAffected !== undefined) {
    const values = input.dataTypesAffected;
    if (!Array.isArray(values) || values.length > 100 || values.some(value => typeof value !== 'string' || !value.trim() || value.trim().length > 200)) return 'Affected data types must contain 100 valid entries or fewer.';
  }
  for (const [label, key, limit] of [['Description', 'description', 4000], ['Business impact', 'impact', 4000], ['Root cause', 'rootCause', 4000], ['Remediation', 'remediation', 4000], ['Lessons learned', 'lessonsLearned', 4000]] as const) {
    const raw = input[key];
    if (raw !== undefined && raw !== null && (typeof raw !== 'string' || raw.trim().length > limit)) return `${label} must be text of ${limit} characters or fewer.`;
  }
  if (input.assignedTo !== undefined && input.assignedTo !== null && (typeof input.assignedTo !== 'string' || !input.assignedTo.trim() || input.assignedTo.trim().length > 200)) return 'Assignee reference is invalid.';
  return null;
}

function assertTransition<T extends string>(current: T, next: T, transitions: Record<T, readonly T[]>, label: string) {
  if (current === next) return;
  if (!transitions[current]?.includes(next)) {
    throw new SupplierLifecycleError('INVALID_STATUS_TRANSITION', `${label} cannot transition from ${current} to ${next}.`);
  }
}

export function assertSupplierTransition(current: SupplierStatus, next: SupplierStatus) {
  assertTransition(current, next, supplierTransitions, 'Supplier');
}

export function assertAssessmentTransition(current: SupplierAssessmentStatus, next: SupplierAssessmentStatus) {
  assertTransition(current, next, assessmentTransitions, 'Assessment');
}

export function assertContractTransition(current: SupplierContractStatus, next: SupplierContractStatus) {
  assertTransition(current, next, contractTransitions, 'Contract');
}

export function assertQuestionnaireTransition(current: SupplierQuestionnaireStatus, next: SupplierQuestionnaireStatus) {
  assertTransition(current, next, questionnaireTransitions, 'Questionnaire');
}

export function assertQuestionnaireResponseAllowed(status: SupplierQuestionnaireStatus, isTemplate: boolean) {
  if (isTemplate) throw new SupplierLifecycleError('TEMPLATE_RESPONSE_PROHIBITED', 'Template questionnaires cannot record supplier responses.');
  if (!['sent', 'in_progress'].includes(status)) {
    throw new SupplierLifecycleError('QUESTIONNAIRE_NOT_OPEN', 'Responses can only be recorded while a questionnaire is sent or in progress.');
  }
}

export function assertSupplierIncidentTransition(current: SupplierIncidentStatus, next: SupplierIncidentStatus) {
  assertTransition(current, next, incidentTransitions, 'Supplier incident');
}

export function assertSupplierIncidentResolution(next: SupplierIncidentStatus, rootCause?: string | null, remediation?: string | null) {
  if (next === 'resolved' && (!rootCause?.trim() || !remediation?.trim())) {
    throw new SupplierLifecycleError('RESOLUTION_EVIDENCE_REQUIRED', 'Root cause and remediation are required before resolving a supplier incident.');
  }
}

export function assertIndependentDecision(createdBy: string | null | undefined, reviewerId: string, decision: string) {
  if (['approved', 'approved_with_conditions', 'rejected'].includes(decision) && createdBy && createdBy === reviewerId) {
    throw new SupplierLifecycleError('SELF_APPROVAL_PROHIBITED', 'The record creator cannot make the independent approval decision.');
  }
}

export function calculateContractDates(expirationDate?: string | null, noticeDays = 0, now = new Date()) {
  if (!expirationDate) return { daysToExpiry: null, noticeDate: null, renewalState: 'not_scheduled' as const };
  if (!isIsoDate(expirationDate)) throw new SupplierLifecycleError('INVALID_DATE', 'Contract expiry date is invalid.');
  const expiry = new Date(`${expirationDate.slice(0, 10)}T00:00:00.000Z`);
  if (Number.isNaN(expiry.getTime())) throw new SupplierLifecycleError('INVALID_DATE', 'Contract expiry date is invalid.');
  const today = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  const daysToExpiry = Math.ceil((expiry.getTime() - today.getTime()) / 86_400_000);
  const noticeDate = new Date(expiry.getTime() - Math.max(0, noticeDays) * 86_400_000).toISOString().slice(0, 10);
  return {
    daysToExpiry,
    noticeDate,
    renewalState: daysToExpiry < 0 ? 'overdue' as const : today.toISOString().slice(0, 10) >= noticeDate ? 'action_required' as const : 'scheduled' as const,
  };
}

export function assertSupplierCanOffboard(openContracts: number, openActions: number) {
  if (openContracts > 0 || openActions > 0) {
    throw new SupplierLifecycleError('OFFBOARDING_BLOCKED', `Supplier has ${openContracts} active contracts and ${openActions} open actions.`);
  }
}
