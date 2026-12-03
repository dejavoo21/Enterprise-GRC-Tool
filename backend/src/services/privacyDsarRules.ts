export function isDsarWithinSla(dueDate: string, completionDate?: string | null, now = new Date()): boolean {
  const due = new Date(dueDate);
  if (Number.isNaN(due.getTime())) throw new Error('A valid DSAR due date is required.');
  due.setUTCHours(23, 59, 59, 999);

  const assessedAt = completionDate ? new Date(completionDate) : now;
  if (Number.isNaN(assessedAt.getTime())) throw new Error('A valid DSAR completion date is required.');
  return assessedAt.getTime() <= due.getTime();
}

export type DsarLifecycleAction = 'start' | 'complete';

export function assertDsarLifecycleTransition(
  currentStatus: string,
  action: DsarLifecycleAction,
  evidence: unknown,
): string[] {
  if (action === 'start') {
    if (currentStatus !== 'submitted') throw new Error('Only submitted DSARs can move into progress.');
    return [];
  }
  if (action !== 'complete') throw new Error('Unsupported DSAR lifecycle action.');
  if (currentStatus !== 'in_progress') throw new Error('Only in-progress DSARs can be completed.');
  if (!Array.isArray(evidence) || evidence.length < 1 || evidence.length > 20) {
    throw new Error('Completion requires between 1 and 20 evidence references.');
  }
  const normalized = evidence.map((value) => String(value).trim());
  if (normalized.some((value) => value.length < 2 || value.length > 500) || new Set(normalized).size !== normalized.length) {
    throw new Error('Evidence references must be unique and between 2 and 500 characters.');
  }
  return normalized;
}
