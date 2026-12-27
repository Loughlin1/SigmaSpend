import { describe, expect, it } from 'vitest';
import { budgetCsv, budgetFileName } from './budgetCsv';

const CATEGORIES = [
  { id: 1, name: 'Rent', bucket: '50_needs', subcategories: [] },
  {
    id: 2, name: 'Eating Out', bucket: '30_wants',
    subcategories: [{ id: 3, name: 'Coffee', bucket: '30_wants' }, { id: 4, name: 'Restaurants', bucket: '30_wants' }],
  },
  { id: 5, name: 'Pension', bucket: '20_savings', subcategories: [] },
  { id: 6, name: 'Hobbies', bucket: null, subcategories: [] },
];
const BUDGETS = { 1: { amount: 500 }, 2: { amount: 60 }, 3: { amount: 30 } };
const flow = (out, back = 0, saved = 0) => ({ out, in: back, saved });
const DATA = {
  catMap: {
    Rent: { '2026-08': flow(500), '2026-09': flow(520) },
    'Eating Out': { '2026-08': flow(50), '2026-09': flow(80, 10) }, // £10 of September's was paid back
    Pension: { '2026-08': flow(0, 0, 100), '2026-09': flow(0, 0, -40) },
  },
  subMap: { Coffee: { '2026-08': flow(20), '2026-09': flow(35.1) }, Restaurants: { '2026-09': flow(40, 10) } },
};
const make = (months, over = {}) => budgetCsv({ categories: CATEGORIES, budgets: BUDGETS, months, data: DATA, currentKey: '2026-09', ...over });

describe('budgetCsv', () => {
  it('has a month’s budget, spending and what’s left', () => {
    const { headers, rows } = make(['2026-09']);
    expect(headers).toEqual(['Row', 'Bucket', 'Category', 'Subcategory', 'Monthly budget', 'Spent in September 2026', 'Budget left']);
    expect(rows).toEqual([
      ['Category', 'Needs', 'Rent', null, 500, 520, -20],
      ['Category', 'Wants', 'Eating Out', 'Coffee', 30, 35.1, -5.1],
      ['Category', 'Wants', 'Eating Out', 'Restaurants', null, 30, null],
      ['Category', 'Wants', 'Eating Out', 'No subcategory', null, 4.9, null],
      ['Category', 'Savings', 'Pension', null, null, -40, null],
      ['Bucket total', 'Needs', null, null, 500, 520, null],
      ['Bucket total', 'Wants', null, null, 30, 70, null],
      ['Bucket total', 'Savings', null, null, null, -40, null],
      ['Bucket total', 'Not in a bucket', null, null, null, 0, null],
      ['Total', 'Spending and savings', null, null, null, 550, null],
      ['Whole-category budget', null, 'Eating Out', null, 60, 70, -10],
    ]);
  });

  it('has a column a month for a longer period, leaving months to come blank', () => {
    const { headers, rows } = make(['2026-08', '2026-09', '2026-10']);
    expect(headers.slice(4)).toEqual(['Monthly budget', 'Aug 2026', 'Sept 2026', 'Oct 2026', 'Total', 'Average a month', 'Months over budget']);
    expect(rows[0]).toEqual(['Category', 'Needs', 'Rent', null, 500, 500, 520, null, 1020, 510, 1]);
    rows.forEach(r => expect(r).toHaveLength(headers.length));
    const added = rows.filter(r => r[0] === 'Category').reduce((s, r) => s + r[8], 0);
    expect(added).toBeCloseTo(rows.find(r => r[0] === 'Total')[8]);
  });

  it('includes empty categories only when they’re shown on the page', () => {
    const names = (rows) => rows.filter(r => r[0] === 'Category').map(r => r[2]);
    expect(names(make(['2026-09']).rows)).not.toContain('Hobbies');
    expect(names(make(['2026-09'], { showEmpty: true }).rows)).toContain('Hobbies');
  });
});

it('budgetFileName says which months it covers', () => {
  const year = Array.from({ length: 12 }, (_, i) => `2026-${String(i + 1).padStart(2, '0')}`);
  expect(budgetFileName(['2026-09'])).toBe('sigmaspend-budget-2026-09');
  expect(budgetFileName(year)).toBe('sigmaspend-budget-2026');
  expect(budgetFileName(year.slice(0, 6))).toBe('sigmaspend-budget-2026-01-to-2026-06');
});
