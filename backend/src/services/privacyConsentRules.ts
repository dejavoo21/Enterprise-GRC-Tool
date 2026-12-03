export function validateConsentWithdrawal(currentStatus: string, rationale: unknown): string {
  if (currentStatus !== 'granted' && currentStatus !== 'renewed') {
    throw new Error('Only granted or renewed consent can be withdrawn.');
  }
  if (typeof rationale !== 'string') throw new Error('Consent withdrawal rationale must be between 10 and 1000 characters.');
  const reviewedRationale = rationale.trim();
  if (reviewedRationale.length < 10 || reviewedRationale.length > 1000) {
    throw new Error('Consent withdrawal rationale must be between 10 and 1000 characters.');
  }
  return reviewedRationale;
}
