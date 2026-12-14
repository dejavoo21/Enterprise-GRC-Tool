import type { CreateTrainingEngagementInput, EngagementType } from '../types/models.js';

const ENGAGEMENT_TYPES = new Set<EngagementType>(['one_off', 'ongoing_program', 'managed_service', 'retainer']);
const MUTABLE_FIELDS = new Set([
  'title',
  'clientName',
  'engagementType',
  'pricingModelId',
  'estimatedUsers',
  'startDate',
  'endDate',
  'primaryContact',
  'proposalUrl',
  'sowUrl',
]);

export class TrainingEngagementInputError extends Error {
  readonly code = 'INVALID_TRAINING_ENGAGEMENT';
}

function optionalText(value: unknown, label: string, maxLength: number): string | undefined {
  if (value === undefined) return undefined;
  if (typeof value !== 'string') throw new TrainingEngagementInputError(`${label} must be text.`);
  const normalized = value.trim();
  if (normalized.length > maxLength) {
    throw new TrainingEngagementInputError(`${label} must be ${maxLength} characters or fewer.`);
  }
  return normalized;
}

function optionalDate(value: unknown, label: string): string | undefined {
  const normalized = optionalText(value, label, 10);
  if (normalized === undefined || normalized === '') return normalized;
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(normalized);
  if (!match) {
    throw new TrainingEngagementInputError(`${label} must be a valid YYYY-MM-DD date.`);
  }
  const [, yearText, monthText, dayText] = match;
  const year = Number(yearText);
  const month = Number(monthText);
  const day = Number(dayText);
  const parsed = new Date(Date.UTC(year, month - 1, day));
  if (parsed.getUTCFullYear() !== year || parsed.getUTCMonth() !== month - 1 || parsed.getUTCDate() !== day) {
    throw new TrainingEngagementInputError(`${label} must be a valid YYYY-MM-DD date.`);
  }
  return normalized;
}

function optionalUrl(value: unknown, label: string): string | undefined {
  const normalized = optionalText(value, label, 2048);
  if (normalized === undefined || normalized === '') return normalized;
  let parsed: URL;
  try {
    parsed = new URL(normalized);
  } catch {
    throw new TrainingEngagementInputError(`${label} must be a valid HTTPS URL.`);
  }
  if (parsed.protocol !== 'https:') throw new TrainingEngagementInputError(`${label} must use HTTPS.`);
  return normalized;
}

export function normalizeTrainingEngagementInput(
  value: unknown,
  options: { partial?: boolean } = {},
): Partial<CreateTrainingEngagementInput> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new TrainingEngagementInputError('Training engagement input must be an object.');
  }

  const input = value as Record<string, unknown>;
  const unknownFields = Object.keys(input).filter((field) => !MUTABLE_FIELDS.has(field));
  if (unknownFields.length) {
    throw new TrainingEngagementInputError(`Unsupported training engagement fields: ${unknownFields.join(', ')}.`);
  }
  if (options.partial && Object.keys(input).length === 0) {
    throw new TrainingEngagementInputError('At least one training engagement field is required.');
  }

  const output: Partial<CreateTrainingEngagementInput> = {};
  if (!options.partial || input.title !== undefined) {
    const title = optionalText(input.title, 'Title', 300);
    if (!title) throw new TrainingEngagementInputError('Title is required.');
    output.title = title;
  }
  if (!options.partial || input.engagementType !== undefined) {
    if (typeof input.engagementType !== 'string' || !ENGAGEMENT_TYPES.has(input.engagementType as EngagementType)) {
      throw new TrainingEngagementInputError('Engagement type is invalid.');
    }
    output.engagementType = input.engagementType as EngagementType;
  }

  const textFields = [
    ['clientName', 'Client name', 300],
    ['pricingModelId', 'Pricing model ID', 200],
    ['primaryContact', 'Primary contact', 300],
  ] as const;
  for (const [field, label, maxLength] of textFields) {
    if (input[field] !== undefined) output[field] = optionalText(input[field], label, maxLength);
  }

  if (input.estimatedUsers !== undefined) {
    if (!Number.isInteger(input.estimatedUsers) || Number(input.estimatedUsers) < 1 || Number(input.estimatedUsers) > 10_000_000) {
      throw new TrainingEngagementInputError('Estimated users must be an integer from 1 to 10000000.');
    }
    output.estimatedUsers = Number(input.estimatedUsers);
  }

  if (input.startDate !== undefined) output.startDate = optionalDate(input.startDate, 'Start date');
  if (input.endDate !== undefined) output.endDate = optionalDate(input.endDate, 'End date');
  if (output.startDate && output.endDate && output.endDate < output.startDate) {
    throw new TrainingEngagementInputError('End date cannot be before start date.');
  }
  if (input.proposalUrl !== undefined) output.proposalUrl = optionalUrl(input.proposalUrl, 'Proposal URL');
  if (input.sowUrl !== undefined) output.sowUrl = optionalUrl(input.sowUrl, 'Statement of work URL');

  return output;
}
