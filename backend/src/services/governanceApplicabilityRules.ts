export type RaciStatus = 'draft' | 'under_review' | 'approved' | 'archived';
export type SoaStatus = 'draft' | 'under_review' | 'approved' | 'superseded' | 'archived';
export type ImplementationStatus = 'implemented' | 'partially_implemented' | 'not_implemented' | 'not_applicable';

const raciTransitions: Record<RaciStatus, RaciStatus[]> = {
  draft: ['under_review', 'archived'], under_review: ['draft', 'approved'], approved: ['under_review', 'archived'], archived: [],
};
const soaTransitions: Record<SoaStatus, SoaStatus[]> = {
  draft: ['under_review', 'archived'], under_review: ['draft', 'approved'], approved: ['superseded'], superseded: ['archived'], archived: [],
};

export function validateRaciAssignment(input: { accountable?: unknown; responsible?: unknown; consulted?: unknown; informed?: unknown; frameworkCode?: unknown; frameworkVersion?: unknown; businessUnit?: unknown; location?: unknown; controlOwner?: unknown; reviewFrequency?: unknown; lastReview?: unknown; nextReview?: unknown; status?: RaciStatus }) {
  if (typeof input.accountable !== 'string' || !input.accountable.trim()) return input.status === 'approved' ? 'An Accountable person or role is required before approval.' : 'An Accountable person or role is required.';
  if (input.accountable.trim().length > 200) return 'Accountable must be 200 characters or fewer.';
  for (const [label, raw, required] of [['Responsible', input.responsible, true], ['Consulted', input.consulted, false], ['Informed', input.informed, false]] as const) {
    if (raw === undefined || raw === null) {
      if (required) return input.status === 'approved' ? 'At least one Responsible assignment is required before approval.' : 'At least one Responsible assignment is required.';
      continue;
    }
    if (!Array.isArray(raw)) return `${label} assignments must be an array.`;
    if (required && !raw.some(value => typeof value === 'string' && value.trim())) return input.status === 'approved' ? 'At least one Responsible assignment is required before approval.' : 'At least one Responsible assignment is required.';
    if (raw.length > 100) return `${label} assignments must contain 100 entries or fewer.`;
    if (raw.some(value => typeof value !== 'string' || !value.trim() || value.trim().length > 200)) return `${label} assignments must contain valid names or roles.`;
  }
  for (const [label, raw] of [['Framework code', input.frameworkCode], ['Framework version', input.frameworkVersion], ['Business unit', input.businessUnit], ['Location', input.location], ['Control owner', input.controlOwner]] as const) {
    if (raw === undefined || raw === null) continue;
    if (typeof raw !== 'string') return `${label} must be text.`;
    if (raw.trim().length > 200) return `${label} must be 200 characters or fewer.`;
  }
  if (input.reviewFrequency !== undefined && input.reviewFrequency !== null && !['annual', 'quarterly', 'monthly'].includes(String(input.reviewFrequency))) return 'Review frequency must be annual, quarterly or monthly.';
  for (const [label, raw] of [['Last review', input.lastReview], ['Next review', input.nextReview]] as const) {
    if (raw === undefined || raw === null || raw === '') continue;
    if (typeof raw !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(raw)) return `${label} must be a valid ISO date.`;
    const timestamp = Date.parse(`${raw}T00:00:00Z`);
    if (Number.isNaN(timestamp) || new Date(timestamp).toISOString().slice(0, 10) !== raw) return `${label} must be a valid ISO date.`;
  }
  return null;
}

export function validateSoaDraft(input: { frameworkCode?: unknown; frameworkVersion?: unknown; scopeName?: unknown; changeJustification?: unknown }) {
  const fields = [
    ['Framework code', input.frameworkCode, 100],
    ['Framework version', input.frameworkVersion, 100],
    ['Scope name', input.scopeName, 200],
  ] as const;
  for (const [label, raw, maximum] of fields) {
    const value = typeof raw === 'string' ? raw.trim() : '';
    if (!value) return `${label} is required.`;
    if (value.length > maximum) return `${label} must be ${maximum} characters or fewer.`;
  }
  if (input.changeJustification !== undefined && input.changeJustification !== null && typeof input.changeJustification !== 'string') return 'Change justification must be text.';
  if (typeof input.changeJustification === 'string' && input.changeJustification.trim().length > 2000) return 'Change justification must be 2000 characters or fewer.';
  return null;
}

export function validateGovernanceScope(input: { name?: unknown; businessUnit?: unknown; location?: unknown; description?: unknown }) {
  const fields = [
    ['Scope name', input.name, 200, true],
    ['Business unit', input.businessUnit, 200, false],
    ['Location', input.location, 200, false],
    ['Description', input.description, 2000, false],
  ] as const;
  for (const [label, raw, maximum, required] of fields) {
    if (raw !== undefined && raw !== null && typeof raw !== 'string') return `${label} must be text.`;
    const value = typeof raw === 'string' ? raw.trim() : '';
    if (required && !value) return `${label} is required.`;
    if (value.length > maximum) return `${label} must be ${maximum} characters or fewer.`;
  }
  return null;
}

export function validateSoaControl(input: { applicable?: unknown; justification?: unknown; implementationStatus?: unknown; implementationDescription?: unknown; controlOwner?: unknown; riskIds?: unknown; policyIds?: unknown; evidenceIds?: unknown }) {
  if (typeof input.applicable !== 'boolean') return 'Applicability must be true or false.';
  if (typeof input.justification !== 'string' || !input.justification.trim()) return 'Applicability justification is required.';
  if (input.justification.trim().length > 2000) return 'Applicability justification must be 2000 characters or fewer.';
  const allowedStatuses: ImplementationStatus[] = ['implemented', 'partially_implemented', 'not_implemented', 'not_applicable'];
  if (typeof input.implementationStatus !== 'string' || !allowedStatuses.includes(input.implementationStatus as ImplementationStatus)) return 'A valid implementation status is required.';
  if (input.implementationDescription !== undefined && input.implementationDescription !== null && typeof input.implementationDescription !== 'string') return 'Implementation description must be text.';
  if (typeof input.implementationDescription === 'string' && input.implementationDescription.trim().length > 4000) return 'Implementation description must be 4000 characters or fewer.';
  if (input.controlOwner !== undefined && input.controlOwner !== null && typeof input.controlOwner !== 'string') return 'Control owner must be text.';
  if (typeof input.controlOwner === 'string' && input.controlOwner.trim().length > 200) return 'Control owner must be 200 characters or fewer.';
  for (const [label, raw] of [['Risk', input.riskIds], ['Policy', input.policyIds], ['Evidence', input.evidenceIds]] as const) {
    if (raw === undefined || raw === null) continue;
    if (!Array.isArray(raw)) return `${label} references must be an array.`;
    if (raw.length > 100) return `${label} references must contain 100 records or fewer.`;
    if (raw.some(value => typeof value !== 'string' || !value.trim() || value.trim().length > 200)) return `${label} references must contain valid identifiers.`;
  }
  if (!input.applicable && input.implementationStatus && input.implementationStatus !== 'not_applicable') return 'Excluded controls must use the not_applicable implementation status.';
  if (input.applicable && input.implementationStatus === 'not_applicable') return 'Applicable controls cannot use the not_applicable implementation status.';
  if (input.implementationStatus === 'implemented' && (typeof input.implementationDescription !== 'string' || !input.implementationDescription.trim())) return 'Implemented controls require an actual implementation description.';
  return null;
}

export function assertRaciTransition(from: RaciStatus, to: RaciStatus) {
  if (!raciTransitions[from]?.includes(to)) throw new Error(`Invalid RACI transition from ${from} to ${to}.`);
}

export function assertSoaTransition(from: SoaStatus, to: SoaStatus) {
  if (!soaTransitions[from]?.includes(to)) throw new Error(`Invalid SoA transition from ${from} to ${to}.`);
}

export function validateGovernanceLifecycleReason(reason: unknown) {
  const value = typeof reason === 'string' ? reason.trim() : '';
  if (value.length < 10) return 'A substantive lifecycle rationale of at least 10 characters is required.';
  if (value.length > 1000) return 'Lifecycle rationale must be 1000 characters or fewer.';
  return null;
}

export function validateSoaVersionJustification(reason: unknown) {
  const value = typeof reason === 'string' ? reason.trim() : '';
  if (value.length < 10) return 'A substantive version justification of at least 10 characters is required.';
  if (value.length > 2000) return 'Version justification must be 2000 characters or fewer.';
  return null;
}

export function validateSoaPublicationReason(reason: unknown) {
  const value = typeof reason === 'string' ? reason.trim() : '';
  if (value.length < 10) return 'A substantive publication approval rationale of at least 10 characters is required.';
  if (value.length > 1000) return 'Publication approval rationale must be 1000 characters or fewer.';
  return null;
}

export function validateGovernanceImportDecisionReason(reason: unknown) {
  const value = typeof reason === 'string' ? reason.trim() : '';
  if (value.length < 10) return 'A substantive import decision rationale of at least 10 characters is required.';
  if (value.length > 1000) return 'Import decision rationale must be 1000 characters or fewer.';
  return null;
}

export function validateGovernanceImportBatch(input: { kind?: unknown; sourceName?: unknown; rows?: unknown }) {
  if (input.kind !== 'raci' && input.kind !== 'soa') return 'Import type must be raci or soa.';
  if (typeof input.sourceName !== 'string' || !input.sourceName.trim()) return 'Import source name is required.';
  if (input.sourceName.trim().length > 200) return 'Import source name must be 200 characters or fewer.';
  if (!Array.isArray(input.rows) || input.rows.length === 0) return 'At least one import row is required.';
  if (input.rows.length > 1000) return 'Import batches must contain 1000 rows or fewer.';
  if (input.rows.some(row => !row || typeof row !== 'object' || Array.isArray(row))) return 'Every import row must be an object.';
  return null;
}

export function assertIndependentApproval(createdBy: string, actor: string) {
  if (createdBy.trim().toLowerCase() === actor.trim().toLowerCase()) throw new Error('Independent approval is required; the author cannot approve this record.');
}

export function redactSoaControl<T extends Record<string, unknown>>(control: T) {
  const { evidence_ids: _evidence, risk_ids: _risks, implementation_description: _implementation, ...publicFields } = control;
  return publicFields;
}

export function normalizeRaciImportRoles(value: unknown): unknown {
  if (Array.isArray(value)) return value;
  if (typeof value === 'string') return value.split(',').map(item => item.trim()).filter(Boolean);
  return value;
}

export function normalizeSoaImportApplicability(value: unknown): unknown {
  if (value === true || value === 'true') return true;
  if (value === false || value === 'false') return false;
  return value;
}

export function validateImportRows(rows: Array<Record<string, unknown>>, kind: 'raci' | 'soa') {
  const seen = new Set<string>();
  return rows.map((row, index) => {
    const controlId = String(row.controlId || row.control_id || '').trim();
    const scope = String(row.scope || '').trim();
    const key = `${controlId.toLowerCase()}::${scope.toLowerCase()}`;
    const errors: string[] = [];
    if (!controlId) errors.push('Control ID is required.');
    if (!scope) errors.push('Scope is required.');
    if (seen.has(key)) errors.push('Duplicate control and scope assignment.');
    seen.add(key);
    if (kind === 'raci') {
      const validation = validateRaciAssignment({ accountable: row.accountable, responsible: normalizeRaciImportRoles(row.responsible), consulted: normalizeRaciImportRoles(row.consulted ?? []), informed: normalizeRaciImportRoles(row.informed ?? []), frameworkCode: row.frameworkCode ?? row.framework_code, frameworkVersion: row.frameworkVersion ?? row.framework_version, businessUnit: row.businessUnit ?? row.business_unit, location: row.location, controlOwner: row.controlOwner ?? row.control_owner, reviewFrequency: row.reviewFrequency ?? row.review_frequency, lastReview: row.lastReview ?? row.last_review, nextReview: row.nextReview ?? row.next_review, status: 'draft' });
      if (validation) errors.push(validation);
    }
    if (kind === 'soa') {
      if (!String(row.documentId || row.document_id || '').trim()) errors.push('SoA document ID is required.');
      const validation = validateSoaControl({ applicable: normalizeSoaImportApplicability(row.applicable), justification: row.justification, implementationStatus: row.implementationStatus ?? row.implementation_status, implementationDescription: row.implementationDescription ?? row.implementation_description, controlOwner: row.controlOwner ?? row.control_owner });
      if (validation) errors.push(validation);
    }
    return { row: index + 1, controlId, valid: errors.length === 0, errors };
  });
}

export function assertImportTransition(from:string,to:string){
  const allowed:Record<string,string[]>={preview:['pending_approval'],pending_approval:['approved','rejected'],approved:['applied'],rejected:[],applied:[]};
  if(!allowed[from]?.includes(to))throw new Error(`Invalid governance import transition from ${from} to ${to}.`);
}
