import type { Vendor } from '../types/vendor';

const TERMINAL_SUPPLIER_STATUSES = new Set(['offboarded', 'archived']);
const DATE_ONLY = /^(\d{4})-(\d{2})-(\d{2})$/;

function utcDateKey(value: string): number | null {
  const match = DATE_ONLY.exec(value.slice(0, 10));
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const key = Date.UTC(year, month - 1, day);
  const parsed = new Date(key);
  return parsed.getUTCFullYear() === year && parsed.getUTCMonth() === month - 1 && parsed.getUTCDate() === day ? key : null;
}

export function isSupplierReviewOverdue(vendor: Pick<Vendor, 'status' | 'nextReviewDate'>, now = new Date()): boolean {
  if (TERMINAL_SUPPLIER_STATUSES.has(vendor.status) || !vendor.nextReviewDate) return false;
  const reviewDay = utcDateKey(vendor.nextReviewDate);
  if (reviewDay === null) return false;
  const today = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  return reviewDay < today;
}

export function countOverdueSupplierReviews(vendors: Array<Pick<Vendor, 'status' | 'nextReviewDate'>>, now = new Date()): number {
  return vendors.filter(vendor => isSupplierReviewOverdue(vendor, now)).length;
}
