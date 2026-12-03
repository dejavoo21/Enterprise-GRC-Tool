import type { EsgMaturityAssessmentInput, EsgMaturityLevel } from '../types/esg.js';

const LEVELS = new Set<EsgMaturityLevel>(['initial', 'developing', 'defined', 'managed', 'leading']);

export class EsgMaturityValidationError extends Error {}

function boundedText(value: unknown, label: string, minimum: number, maximum: number) {
  const text = typeof value === 'string' ? value.trim() : '';
  if (text.length < minimum || text.length > maximum) {
    throw new EsgMaturityValidationError(`${label} must be between ${minimum} and ${maximum} characters.`);
  }
  return text;
}

function reviewedList(value: unknown, label: string) {
  if (!Array.isArray(value) || value.length < 1 || value.length > 10) {
    throw new EsgMaturityValidationError(`${label} must contain between 1 and 10 reviewed items.`);
  }
  const items = value.map((item) => boundedText(item, label, 3, 500));
  if (new Set(items.map((item) => item.toLowerCase())).size !== items.length) {
    throw new EsgMaturityValidationError(`${label} must not contain duplicate items.`);
  }
  return items;
}

export function normalizeEsgMaturityAssessment(input: Partial<EsgMaturityAssessmentInput>) {
  if (!LEVELS.has(input.level as EsgMaturityLevel)) {
    throw new EsgMaturityValidationError('Maturity level must be initial, developing, defined, managed or leading.');
  }
  const score = Number(input.score);
  if (!Number.isFinite(score) || !Number.isInteger(score) || score < 0 || score > 100) {
    throw new EsgMaturityValidationError('Maturity score must be a whole number from 0 to 100.');
  }
  if (input.acknowledged !== true) {
    throw new EsgMaturityValidationError('The reviewer must acknowledge the maturity assessment.');
  }
  return {
    level: input.level as EsgMaturityLevel,
    score,
    strengths: reviewedList(input.strengths, 'Strengths'),
    priorities: reviewedList(input.priorities, 'Priorities'),
    rationale: boundedText(input.rationale, 'Assessment rationale', 10, 2000),
  };
}

export function normalizeEsgMaturityActor(userId: unknown, email: unknown) {
  return {
    userId: boundedText(userId, 'Assessor user ID', 1, 200),
    email: boundedText(email, 'Assessor email', 3, 320),
  };
}
