import { describe, it, expect } from 'vitest';
import { historyWithChanges, payFigures } from './payUtils';

const periods = [
  { month: '2026-03', monthly_net_income: 3300, monthly_gross_income: 4600, monthly_hours: 150 },
  { month: '2026-01', monthly_net_income: 3000, monthly_gross_income: 4200, monthly_hours: 150 },
];

describe('historyWithChanges', () => {
  it('lists newest first with the change in take-home pay', () => {
    const h = historyWithChanges(periods);
    expect(h.map(p => p.month)).toEqual(['2026-03', '2026-01']);
    expect(h[0].netChange).toBe(300);
    expect(h[0].netChangePct).toBeCloseTo(10);
    expect(h[1].netChange).toBeNull();
  });
});

describe('payFigures', () => {
  it('works out hourly pay and deductions', () => {
    const f = payFigures(periods[1]);
    expect(f.hourlyNet).toBe(20);
    expect(f.hourlyGross).toBe(28);
    expect(f.deductions).toBe(1200);
    expect(f.deductionsPct).toBeCloseTo(28.57, 1);
    expect(f.weeklyHours).toBeCloseTo(34.6, 1);
    expect(f.yearlyGross).toBe(50400);
  });
  it('leaves out what it can’t work out', () => {
    const f = payFigures({ monthly_net_income: 3000 });
    expect(f.hourlyNet).toBeNull();
    expect(f.deductions).toBeNull();
    expect(payFigures(null).net).toBeNull();
  });
});

import { payCategoryMatches, payReceivedSeries, payReceivedMonths } from './payUtils';

const categories = [
  { id: 1, name: 'Income', subcategories: [{ id: 2, name: 'Salary' }, { id: 3, name: 'Freelance' }] },
  { id: 4, name: 'Food', subcategories: [] },
];

describe('payCategoryMatches', () => {
  it('matches subcategories and whole categories', () => {
    expect(payCategoryMatches(categories, [2]).matches).toEqual([{ type: 'subcategory', name: 'Salary', parent: 'Income' }]);
    expect(payCategoryMatches(categories, [1]).matches).toEqual([{ type: 'category', name: 'Income' }]);
  });
  it('doesn’t count a subcategory twice when its parent is chosen', () => {
    expect(payCategoryMatches(categories, [1, 2]).names).toEqual(['Income']);
  });
  it('ignores ids that no longer exist', () => {
    expect(payCategoryMatches(categories, [99]).matches).toEqual([]);
  });
});

describe('payReceivedSeries and payReceivedMonths', () => {
  it('compares what came in with the pay history', () => {
    const sources = [{ key: 's0' }, { key: 's1' }];
    const s = payReceivedSeries(['2026-01', '2026-02'], { '2026-01': { s0: 4000, s1: 300 } }, [{ month: '2026-01', monthly_net_income: 4200 }], sources);
    expect(s[0]).toMatchObject({ s0: 4000, s1: 300, received: 4300, expected: 4200, difference: 100 });
    expect(s[1]).toMatchObject({ s0: 0, s1: 0, received: 0, expected: 4200, difference: -4200 });
  });
  it('shows 12 months, or back to the first pay change, up to 36', () => {
    expect(payReceivedMonths([], '2026-12')).toHaveLength(12);
    expect(payReceivedMonths([{ month: '2025-06' }], '2026-12')[0]).toBe('2025-06');
    expect(payReceivedMonths([{ month: '2010-01' }], '2026-12')).toHaveLength(36);
  });
});

import { paySources, payReceivedBySource, MAX_PAY_SOURCES } from './payUtils';

describe('paySources', () => {
  const m = (n) => ({ type: 'subcategory', name: `S${n}` });
  it('gives each chosen category its own source, in the order chosen', () => {
    expect(paySources([m(1), m(2)]).map(s => [s.key, s.label])).toEqual([['s0', 'S1'], ['s1', 'S2']]);
  });
  it('puts the biggest source first but keeps each colour with its source', () => {
    const rows = [
      { period: '2026-01', type: 'subcategory', category_name: 'S1', total_income: 300 },
      { period: '2026-01', type: 'subcategory', category_name: 'S2', total_income: 4200 },
      { period: '2026-02', type: 'subcategory', category_name: 'S2', total_income: 4200 },
    ];
    expect(paySources([m(1), m(2)], rows).map(s => [s.key, s.label, s.colour])).toEqual([['s0', 'S2', 1], ['s1', 'S1', 0]]);
  });
  it('folds the smallest sources into Other', () => {
    const rows = [{ period: '2026-01', type: 'subcategory', category_name: 'S7', total_income: 9000 }];
    const sources = paySources(Array.from({ length: MAX_PAY_SOURCES + 2 }, (_, i) => m(i)), rows);
    expect(sources[0].label).toBe('S7');
    expect(sources.at(-1).names).toEqual(['S5', 'S6']);
  });
  it('adds sources past the limit together as Other', () => {
    const sources = paySources(Array.from({ length: MAX_PAY_SOURCES + 2 }, (_, i) => m(i)));
    expect(sources).toHaveLength(MAX_PAY_SOURCES + 1);
    expect(sources.at(-1)).toMatchObject({ key: 'other', label: 'Other', names: ['S6', 'S7'] });
  });
});

describe('payReceivedBySource', () => {
  it('splits each month’s money in by source', () => {
    const { matches } = payCategoryMatches(categories, [2, 3]);
    const rows = [
      { period: '2026-01', type: 'subcategory', category_name: 'Salary', total_income: 4200 },
      { period: '2026-01', type: 'subcategory', category_name: 'Freelance', total_income: 300 },
      { period: '2026-01', type: 'category', category_name: 'Income', total_income: 4500 },
    ];
    expect(payReceivedBySource(rows, paySources(matches, rows))).toEqual({ '2026-01': { s0: 4200, s1: 300 } });
  });
});
