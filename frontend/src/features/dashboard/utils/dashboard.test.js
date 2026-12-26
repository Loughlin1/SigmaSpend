import { describe, it, expect } from 'vitest';
import {
  budgetProgress, formatGBP, formatGBPCompact, isMonthKey, monthBounds, monthWindow,
  monthlyTotals, percentChange, pickDefaultMonth, shiftMonth, topCategories,
} from './dashboard';

const total = (period, income, expenses) => ({
  period, type: 'total', category_name: null, total_income: income, total_expenses: expenses, net: income - expenses,
});
const cat = (period, name, expenses, income = 0, type = 'category', parent_name = null) => ({
  period, type, category_name: name, parent_name, total_income: income, total_expenses: expenses, net: income - expenses,
});

describe('month helpers', () => {
  it('shifts across year boundaries', () => {
    expect(shiftMonth('2026-01', -1)).toBe('2025-12');
    expect(shiftMonth('2025-12', 1)).toBe('2026-01');
    expect(shiftMonth('2026-03', -14)).toBe('2025-01');
  });

  it('gives a month\'s first and last day, including leap years', () => {
    expect(monthBounds('2024-02')).toEqual({ start_date: '2024-02-01', end_date: '2024-02-29' });
    expect(monthBounds('2026-11')).toEqual({ start_date: '2026-11-01', end_date: '2026-11-30' });
  });

  it('lists a window of months, oldest first', () => {
    expect(monthWindow('2026-02', 3)).toEqual(['2025-12', '2026-01', '2026-02']);
    expect(monthWindow('2026-12')).toHaveLength(12);
  });

  it('validates month keys', () => {
    expect(isMonthKey('2026-09')).toBe(true);
    expect(isMonthKey('2026-13')).toBe(false);
    expect(isMonthKey('2026-9')).toBe(false);
    expect(isMonthKey(null)).toBe(false);
  });
});

describe('pickDefaultMonth', () => {
  const totals = monthlyTotals([total('2026-08', 2000, 900), total('2026-09', 0, 450), total('2026-10', 0, 0)]);

  it('uses the current month when it has activity', () => {
    expect(pickDefaultMonth(totals, '2026-09')).toBe('2026-09');
  });

  it('falls back to the latest month with activity', () => {
    expect(pickDefaultMonth(totals, '2026-12')).toBe('2026-09');
  });

  it('stays on the current month when there is no data at all', () => {
    expect(pickDefaultMonth({}, '2026-12')).toBe('2026-12');
  });
});

describe('monthlyTotals', () => {
  it('nets paybacks and transfers per category, leaving net unchanged', () => {
    const totals = monthlyTotals([
      total('2026-09', 4800, 790),
      cat('2026-09', 'Salary', 0, 4200),
      cat('2026-09', 'Eating Out', 120, 40),                      // £40 paid back by a friend
      cat('2026-09', 'Savings', 500, 500),                        // transfer: out of current, into savings
      cat('2026-09', 'Bills', 170, 60),
    ]);
    // Spent: 80 + 0 + 110 = 190 (not 790). Income: 4,200 (not 4,800). Net: 4,010 either way.
    expect(totals['2026-09']).toEqual({ income: 4200, expenses: 190, saved: 0, net: 4010 });
  });

  it('counts the Savings bucket as saved, not as spending or income', () => {
    const saving = (row, saved) => ({ ...row, bucket: '20_savings', total_saved: saved });
    const totals = monthlyTotals([
      cat('2026-09', 'Salary', 0, 4200),
      cat('2026-09', 'Food', 400),
      saving(cat('2026-09', 'Rainy day', 500, 500), 500),  // both sides imported
      saving(cat('2026-09', 'ISA', 300), 300),             // only the money leaving imported
      saving(cat('2026-08', 'Rainy day', 0, 200), -200),    // a withdrawal isn't income
    ]);
    expect(totals['2026-09']).toEqual({ income: 4200, expenses: 400, saved: 800, net: 3800 });
    expect(totals['2026-08']).toEqual({ income: 0, expenses: 0, saved: -200, net: 0 });
  });

  it('falls back to the raw totals for a month with no category rows', () => {
    expect(monthlyTotals([total('2026-08', 2000, 900)])['2026-08']).toEqual({ income: 2000, expenses: 900, saved: 0, net: 1100 });
  });
});

describe('percentChange', () => {
  it('compares with the previous value', () => {
    expect(percentChange(120, 100)).toBe(20);
    expect(percentChange(50, 100)).toBe(-50);
  });
  it('returns null with nothing to compare against', () => {
    expect(percentChange(100, 0)).toBeNull();
  });
});

describe('topCategories', () => {
  const rows = [
    cat('2026-09', 'Food', 300), cat('2026-09', 'Transport', 100), cat('2026-09', 'Salary', 0, 3000),
    cat('2026-09', null, 50), cat('2026-09', 'Bills', 200), cat('2026-08', 'Food', 999),
    cat('2026-09', 'Groceries', 120, 0, 'subcategory', 'Food'),
  ];

  it('ranks the month\'s parent categories by spending, ignoring income-only ones', () => {
    const { items, total } = topCategories(rows, '2026-09');
    expect(items.map(c => c.name)).toEqual(['Food', 'Bills', 'Transport', 'Uncategorized']);
    expect(total).toBe(650);
    expect(items[0].share).toBeCloseTo(300 / 650);
  });

  it('groups what doesn\'t fit into "other"', () => {
    const { items, other } = topCategories(rows, '2026-09', 2);
    expect(items).toHaveLength(2);
    expect(other).toEqual({ count: 2, amount: 150 });
  });
});

describe('budgetProgress', () => {
  const categories = [
    { id: 1, name: 'Food', subcategories: [{ id: 11, name: 'Groceries' }] },
    { id: 2, name: 'Transport', subcategories: [] },
    { id: 3, name: 'Fun', subcategories: [] },
  ];
  const rows = [
    cat('2026-09', 'Food', 450, 30),                           // net spend 420
    cat('2026-09', 'Transport', 60),
    cat('2026-09', 'Groceries', 130, 0, 'subcategory', 'Food'),
  ];

  it('matches budgets to spending (net of refunds), sorted by how much is used', () => {
    const items = budgetProgress(
      [
        { category_id: 1, amount: 400, period: 'monthly' },
        { category_id: 2, amount: 1200, period: 'yearly' },  // £100 a month
        { category_id: 11, amount: 150, period: 'monthly' },
        { category_id: 3, amount: 50, period: 'monthly' },
        { category_id: 99, amount: 10, period: 'monthly' },  // unknown category: skipped
      ],
      categories, rows, '2026-09',
    );
    expect(items.map(b => [b.name, b.spent, b.limit, b.status])).toEqual([
      ['Food', 420, 400, 'over'],
      ['Groceries', 130, 150, 'near'],
      ['Transport', 60, 100, 'ok'],
      ['Fun', 0, 50, 'ok'],
    ]);
    expect(items[1]).toMatchObject({ isSubcategory: true, parentName: 'Food' });
  });
});

describe('budgetProgress for savings', () => {
  it('counts what was saved, and marks budgets that are savings targets', () => {
    const bucket = '20_savings';
    const items = budgetProgress(
      [{ category_id: 1, amount: 1000, period: 'monthly' }, { category_id: 11, amount: 500, period: 'monthly' },
        { category_id: 2, amount: 100, period: 'monthly' }],
      [{ id: 1, name: 'Savings', bucket: null, subcategories: [{ id: 11, name: 'Fund', bucket }, { id: 12, name: 'ISA', bucket }] },
        { id: 2, name: 'Food', bucket: '50_needs', subcategories: [] }],
      [{ ...cat('2026-09', 'Savings', 800, 500), total_saved: 800 }, cat('2026-09', 'Food', 50),
        { ...cat('2026-09', 'Fund', 500, 500, 'subcategory', 'Savings'), bucket, total_saved: 500 },
        { ...cat('2026-09', 'ISA', 300, 0, 'subcategory', 'Savings'), bucket, total_saved: 300 }],
      '2026-09',
    );
    expect(items.map(b => [b.name, b.spent, b.isSaving])).toEqual([['Fund', 500, true], ['Savings', 800, true], ['Food', 50, false]]);
  });
});

describe('formatting', () => {
  it('formats pounds', () => {
    expect(formatGBP(1234.5)).toBe('£1,235');
    expect(formatGBP(12.5, { decimals: 2 })).toBe('£12.50');
    expect(formatGBP(-80)).toBe('−£80');
    expect(formatGBP(80, { signed: true })).toBe('+£80');
    expect(formatGBP(0, { signed: true })).toBe('£0');
  });

  it('formats compact axis labels', () => {
    expect(formatGBPCompact(800)).toBe('£800');
    expect(formatGBPCompact(1200)).toBe('£1.2k');
    expect(formatGBPCompact(2000)).toBe('£2k');
    expect(formatGBPCompact(15400)).toBe('£15k');
  });
});
