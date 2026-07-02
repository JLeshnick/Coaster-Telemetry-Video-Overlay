import type { RawRow } from './types';

export function getRowNumber(row: RawRow, key: string, fallback = 0): number {
  const val = row[key];
  if (typeof val === 'number') return val;
  if (typeof val === 'string') {
    const num = parseFloat(val);
    return isNaN(num) ? fallback : num;
  }
  return fallback;
}
