const clampPercentage = (value: number) => Math.max(0, Math.min(100, Math.round(value)));

export function assessedPercentage(numerator: number, denominator: number): number | null {
  if (!Number.isFinite(numerator) || !Number.isFinite(denominator) || denominator <= 0) return null;
  return clampPercentage((numerator / denominator) * 100);
}

export function assessedAverage(values: number[]): number | null {
  const finiteValues = values.filter(Number.isFinite);
  if (finiteValues.length === 0) return null;
  return clampPercentage(finiteValues.reduce((sum, value) => sum + value, 0) / finiteValues.length);
}
