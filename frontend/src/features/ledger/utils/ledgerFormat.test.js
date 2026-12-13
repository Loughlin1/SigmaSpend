import { describe, it, expect } from 'vitest';
import { formatLedgerDate, formatMoney, parseLedgerDate, toIsoDate } from './ledgerFormat';

describe('parseLedgerDate', () => {
  it('reads the API\'s DD/MM/YYYY dates and ISO dates', () => {
    expect(parseLedgerDate('29/09/2026')).toEqual(new Date(2026, 8, 29));
    expect(parseLedgerDate('2026-09-29')).toEqual(new Date(2026, 8, 29));
  });
  it('returns null for anything else', () => {
    expect(parseLedgerDate('')).toBeNull();
    expect(parseLedgerDate('yesterday')).toBeNull();
  });
});

describe('formatLedgerDate', () => {
  const today = new Date(2026, 11, 13);
  it('leaves the year off dates in the current year', () => {
    expect(formatLedgerDate('29/09/2026', today).short).toBe('Tue 29 Sept');
  });
  it('includes the year for other years', () => {
    expect(formatLedgerDate('01/08/2024', today).short).toBe('Thu 1 Aug 2024');
  });
  it('gives a full date for tooltips', () => {
    expect(formatLedgerDate('29/09/2026', today).full).toBe('Tuesday, 29 September 2026');
  });
});

describe('toIsoDate', () => {
  it('uses the local calendar day, whatever the time zone', () => {
    expect(toIsoDate(new Date(2024, 7, 1))).toBe('2024-08-01');
  });
});

describe('formatMoney', () => {
  it('formats pounds and pence', () => {
    expect(formatMoney(1234.5)).toBe('£1,234.50');
    expect(formatMoney(-20)).toBe('−£20.00');
    expect(formatMoney(5, { signed: true })).toBe('+£5.00');
  });
});
