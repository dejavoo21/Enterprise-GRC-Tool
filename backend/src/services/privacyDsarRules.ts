export function isDsarWithinSla(dueDate: string, completionDate?: string | null, now = new Date()): boolean {
  const due = new Date(dueDate);
  if (Number.isNaN(due.getTime())) throw new Error('A valid DSAR due date is required.');
  due.setUTCHours(23, 59, 59, 999);

  const assessedAt = completionDate ? new Date(completionDate) : now;
  if (Number.isNaN(assessedAt.getTime())) throw new Error('A valid DSAR completion date is required.');
  return assessedAt.getTime() <= due.getTime();
}
