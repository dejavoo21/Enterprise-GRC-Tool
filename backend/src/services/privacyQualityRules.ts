const QUALITY_DIMENSIONS = ['completeness', 'accuracy', 'consistency', 'timeliness', 'validity', 'uniqueness'] as const;

export type DataQualityDimensions = Record<(typeof QUALITY_DIMENSIONS)[number], number>;

export function calculateDataQualityScore(input: Partial<DataQualityDimensions>): number {
  const values = QUALITY_DIMENSIONS.map((field) => Number(input[field]));
  if (values.some((value) => !Number.isFinite(value) || value < 0 || value > 100)) {
    throw new Error('Every data quality dimension must be a number from 0 to 100.');
  }
  return Math.round(values.reduce((sum, value) => sum + value, 0) / values.length);
}
