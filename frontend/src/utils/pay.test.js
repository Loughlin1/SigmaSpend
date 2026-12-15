import { describe, it, expect } from 'vitest';
import { payForMonth } from './pay';

const periods = [
  { month: '2026-07', monthly_net_income: 4200 },
  { month: '2025-01', monthly_net_income: 3900 },
];

describe('payForMonth', () => {
  it('uses the latest change made on or before the month', () => {
    expect(payForMonth(periods, '2026-06').monthly_net_income).toBe(3900);
    expect(payForMonth(periods, '2026-07').monthly_net_income).toBe(4200);
    expect(payForMonth(periods, '2027-02').monthly_net_income).toBe(4200);
  });
  it('is null before the first change, or with no history', () => {
    expect(payForMonth(periods, '2024-12')).toBeNull();
    expect(payForMonth([], '2026-01')).toBeNull();
    expect(payForMonth(undefined, '2026-01')).toBeNull();
  });
});
