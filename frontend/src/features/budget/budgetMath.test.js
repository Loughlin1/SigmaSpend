import { describe, it, expect } from 'vitest';
import {
  budgetLines, bucketTarget, bucketTotals, budgetStatus, linesWithSpent, monthRange, monthSlice, planSpent,
  wholeCategories,
} from './budgetMath';
import { BUCKETS } from './budgetConstants';

const f = (out, inn = 0, saved = 0) => ({ out, in: inn, saved });

const categories = [
  { id: 1, name: 'Food', icon: '🍔', bucket: '50_needs', subcategories: [
    { id: 11, name: 'Groceries', bucket: '50_needs' },
    { id: 12, name: 'Coffee', bucket: '30_wants' },
  ] },
  { id: 2, name: 'Rent', bucket: '50_needs', subcategories: [] },
  { id: 3, name: 'Salary', bucket: null, subcategories: [] },
  { id: 4, name: 'Shoes', parent_id: 9, bucket: '30_wants' }, // a subcategory listed flat: skipped
];

describe('budgetLines / linesWithSpent', () => {
  it('plans per subcategory, plus a line for spending filed on the parent itself', () => {
    expect(budgetLines(categories).map(l => [l.key, l.name, l.parentName, l.bucket])).toEqual([
      ['sub-11', 'Groceries', 'Food', '50_needs'],
      ['sub-12', 'Coffee', 'Food', '30_wants'],
      ['direct-1', 'No subcategory', 'Food', '50_needs'],
      ['cat-2', 'Rent', null, '50_needs'],
      ['cat-3', 'Salary', null, ''],
    ]);
  });

  it('gives a subcategory its own icon, or its parent’s', () => {
    const lines = budgetLines([{ id: 1, name: 'Food', icon: '🍔', subcategories: [
      { id: 11, name: 'Groceries' }, { id: 12, name: 'Coffee', icon: '☕' },
    ] }]);
    expect(lines.map(l => l.icon)).toEqual(['🍔', '☕', '🍔']);
  });

  it('reads spending from the flows, and works out what was filed on the parent directly', () => {
    const lines = linesWithSpent(categories, { Food: f(230), Rent: f(900) }, { Groceries: f(150), Coffee: f(50) });
    expect(Object.fromEntries(lines.map(l => [l.key, l.spent]))).toEqual({
      'sub-11': 150, 'sub-12': 50, 'direct-1': 30, 'cat-2': 900, 'cat-3': 0,
    });
  });

  it('nets money paid back within the same category, never below zero', () => {
    const lines = linesWithSpent(
      categories,
      { Food: f(230, 40), Rent: f(900), Salary: f(0, 4200) },
      { Groceries: f(150), Coffee: f(50, 40) },
    );
    const spent = Object.fromEntries(lines.map(l => [l.key, l.spent]));
    expect(spent['sub-12']).toBe(10); // £50 of coffee, £40 paid back
    expect(spent['sub-11']).toBe(150); // Coffee's payback doesn't touch Groceries
    expect(spent['cat-3']).toBe(0); // a salary is nothing spent, not negative spending
  });

  it('counts what was put in to savings less what was taken out, which can be negative', () => {
    const cats = [{ id: 7, name: 'Savings', bucket: null, subcategories: [{ id: 71, name: 'Emergency Fund', bucket: '20_savings' }] }];
    const [fund] = linesWithSpent(cats, { Savings: f(500, 500, 500) }, { 'Emergency Fund': f(500, 500, 500) });
    expect(fund.spent).toBe(500);
    const [drawn] = linesWithSpent(cats, { Savings: f(200, 200, -200) }, { 'Emergency Fund': f(200, 200, -200) });
    expect(drawn.spent).toBe(-200);
  });

  it('drops the parent line when nothing was filed on it directly', () => {
    const lines = linesWithSpent(categories, { Food: f(200) }, { Groceries: f(150), Coffee: f(50) });
    expect(lines.some(l => l.kind === 'direct')).toBe(false);
  });
});

describe('bucketTotals', () => {
  it('adds up each bucket, with unbucketed spending under ""', () => {
    const lines = linesWithSpent(categories, { Food: f(230), Rent: f(900), Salary: f(0, 3000) }, { Groceries: f(150), Coffee: f(50) });
    expect(bucketTotals(lines)).toEqual({ '50_needs': 1080, '30_wants': 50, '20_savings': 0, '': 0 });
  });
});

describe('planSpent', () => {
  it('adds up the buckets, without letting a withdrawal from savings hide spending', () => {
    expect(planSpent({ '50_needs': 2000, '30_wants': 500, '20_savings': 300, '': 99 })).toBe(2800);
    expect(planSpent({ '50_needs': 2000, '30_wants': 500, '20_savings': -200, '': 0 })).toBe(2500);
  });
});

describe('wholeCategories', () => {
  it('lists each category with subcategories, with spending across all of it', () => {
    const lines = linesWithSpent(categories, { Food: f(230, 20), Rent: f(900) }, { Groceries: f(150), Coffee: f(50, 20) });
    expect(wholeCategories(categories, lines)).toEqual([
      { id: 1, key: 'whole-1', name: 'Food', icon: '🍔', subCount: 2, categoryFilter: 'Food', spent: 210 },
    ]);
  });
});

describe('bucketTarget', () => {
  const needs = BUCKETS[0];
  it('uses your own target when set, otherwise the bucket share of take-home', () => {
    expect(bucketTarget(needs, { '50_needs': 1500 }, 4000)).toEqual({ amount: 1500, custom: true });
    expect(bucketTarget(needs, {}, 4000)).toEqual({ amount: 2400, custom: false });
    expect(bucketTarget(needs, {}, '')).toEqual({ amount: 0, custom: false });
  });
});

describe('budgetStatus', () => {
  it('matches the Overview thresholds', () => {
    expect(budgetStatus(10, 0)).toBe('none');
    expect(budgetStatus(50, 100)).toBe('ok');
    expect(budgetStatus(85, 100)).toBe('near');
    expect(budgetStatus(100, 100)).toBe('near');
    expect(budgetStatus(101, 100)).toBe('over');
  });
});

describe('months', () => {
  it('lists months across a year boundary, in either order', () => {
    expect(monthRange('2025-11', '2026-02')).toEqual(['2025-11', '2025-12', '2026-01', '2026-02']);
    expect(monthRange('2026-02', '2025-11')).toEqual(['2025-11', '2025-12', '2026-01', '2026-02']);
  });

  it('slices per-month maps to one month', () => {
    expect(monthSlice({ Food: { '2026-01': f(5), '2026-02': f(7) }, Rent: { '2026-01': f(900) } }, '2026-02'))
      .toEqual({ Food: f(7), Rent: f(0) });
  });
});
