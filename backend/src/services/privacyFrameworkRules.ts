export class PrivacyFrameworkValidationError extends Error {}

export type PrivacyFrameworkStatus = 'planned' | 'active' | 'retired';
export type PrivacyFrameworkAction = 'activate' | 'retire' | 'reactivate';

export function normalizePrivacyFrameworkCode(value: unknown) {
  const code = String(value || '').trim().toUpperCase();
  if (!/^[A-Z0-9][A-Z0-9._-]{1,79}$/.test(code)) throw new PrivacyFrameworkValidationError('Select a valid canonical Privacy framework.');
  return code;
}

export function normalizePrivacyFrameworkDecision(status: PrivacyFrameworkStatus, action: unknown, rationale: unknown) {
  const decision = String(action || '') as PrivacyFrameworkAction;
  const allowed: Record<PrivacyFrameworkStatus, PrivacyFrameworkAction[]> = { planned: ['activate'], active: ['retire'], retired: ['reactivate'] };
  if (!allowed[status].includes(decision)) throw new PrivacyFrameworkValidationError(`A ${status} framework cannot be ${decision || 'updated'} through this decision.`);
  const reason = typeof rationale === 'string' ? rationale.trim() : '';
  if (reason.length < 10 || reason.length > 1000) throw new PrivacyFrameworkValidationError('Framework decision rationale must be between 10 and 1000 characters.');
  return { action: decision, rationale: reason, status: decision === 'retire' ? 'retired' as const : 'active' as const };
}
