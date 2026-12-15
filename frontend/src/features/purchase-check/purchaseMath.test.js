import { describe, it, expect } from 'vitest';
import {
  hourlyRates, hoursToEarn, workingDays, preTaxEquivalent, retirementDate, yearsUntil,
  futureValue, costPerUse, formatHours, formatDays, formatMoney, WORKING_DAYS_PER_MONTH,
} from './purchaseMath';

describe('hourlyRates', () => {
  it('divides monthly pay by monthly hours', () => {
    expect(hourlyRates({ monthlyNet: 3000, monthlyGross: 4500, monthlyHours: 150 }))
      .toEqual({ afterTax: 20, beforeTax: 30 });
  });
  it('returns null for anything missing', () => {
    expect(hourlyRates({ monthlyNet: 3000, monthlyGross: null, monthlyHours: 150 }).beforeTax).toBeNull();
    expect(hourlyRates({ monthlyNet: 3000, monthlyGross: 4500, monthlyHours: '' }))
      .toEqual({ afterTax: null, beforeTax: null });
    expect(hourlyRates({ monthlyNet: 0, monthlyHours: 150 }).afterTax).toBeNull();
  });
});

describe('hoursToEarn and workingDays', () => {
  it('uses after-tax pay', () => {
    expect(hoursToEarn(100, 20)).toBe(5);
    expect(hoursToEarn(0, 20)).toBeNull();
    expect(hoursToEarn(100, null)).toBeNull();
  });
  it('turns hours into working days of average length', () => {
    const hoursPerDay = 150 / WORKING_DAYS_PER_MONTH;
    expect(workingDays(hoursPerDay * 2, 150)).toBeCloseTo(2);
    expect(workingDays(null, 150)).toBeNull();
  });
});

describe('preTaxEquivalent', () => {
  it('scales by gross over net', () => {
    expect(preTaxEquivalent(300, { monthlyNet: 3000, monthlyGross: 4500 })).toBe(450);
    expect(preTaxEquivalent(300, { monthlyNet: 3000 })).toBeNull();
  });
});

describe('retirement', () => {
  it('adds the retirement age to the date of birth', () => {
    expect(retirementDate('1990-06-15', 67)).toEqual(new Date(2057, 5, 15));
    expect(retirementDate(null, 67)).toBeNull();
    expect(retirementDate('nonsense', 67)).toBeNull();
  });
  it('counts years until then, never below zero', () => {
    const today = new Date(2026, 0, 1);
    expect(yearsUntil(new Date(2036, 0, 1), today)).toBeCloseTo(10, 1);
    expect(yearsUntil(new Date(2020, 0, 1), today)).toBe(0);
    expect(yearsUntil(null, today)).toBeNull();
  });
});

describe('futureValue', () => {
  it('compounds once a year', () => {
    expect(futureValue(1000, 10, 2)).toBeCloseTo(1210);
    expect(futureValue(1000, 7, 0)).toBe(1000);
    expect(futureValue(1000, 0, 30)).toBe(1000);
  });
  it('needs a price and years', () => {
    expect(futureValue(0, 7, 10)).toBeNull();
    expect(futureValue(100, 7, null)).toBeNull();
  });
});

describe('costPerUse', () => {
  it('splits the price over every use', () => {
    expect(costPerUse(520, 2, 52)).toEqual({ uses: 104, perUse: 5, perYear: 260, perMonth: 520 / 24 });
  });
  it('needs a positive number of years', () => {
    expect(costPerUse(520, '', 52)).toBeNull();
    expect(costPerUse(520, 0, 52)).toBeNull();
  });
});

describe('formatting', () => {
  it('formats hours readably', () => {
    expect(formatHours(0.25)).toBe('15 min');
    expect(formatHours(2.5)).toBe('2 h 30 min');
    expect(formatHours(1)).toBe('1 hour');
    expect(formatHours(12.34)).toBe('12.3 hours');
    expect(formatHours(1240.4)).toBe('1,240 hours');
    expect(formatHours(null)).toBe('—');
  });
  it('formats days', () => {
    expect(formatDays(0.5)).toBe('under a working day');
    expect(formatDays(1)).toBe('1 working day');
    expect(formatDays(2.46)).toBe('2.5 working days');
  });
  it('formats money with pence under £1,000', () => {
    expect(formatMoney(0.4)).toBe('£0.40');
    expect(formatMoney(12.5)).toBe('£12.50');
    expect(formatMoney(12345.6)).toBe('£12,346');
  });
});
