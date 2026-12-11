type ComplianceCoverageInputs = {
  controlsCoverage: number | null;
  evidenceCoverage: number | null;
  auditAverage: number | null;
  frameworkRiskCoverage: number | null;
  evidenceFreshness: number | null;
};

export function calculateComplianceCoverage(input: ComplianceCoverageInputs): number | null {
  const recordedValues = [
    input.controlsCoverage,
    input.evidenceCoverage,
    input.auditAverage,
    input.frameworkRiskCoverage,
    input.evidenceFreshness,
  ].filter((value): value is number => value !== null);

  if (recordedValues.length === 0) return null;
  const average = recordedValues.reduce((sum, value) => sum + value, 0) / recordedValues.length;
  return Math.max(0, Math.min(100, Math.round(average)));
}
