import { describe, expect, it } from 'vitest';
import { monthlyTotals } from './dashboard';
import { customPeriod, periodChoices, rangeError, spendingCsv, spendingReport } from './spendingReport';

const row = (period, type, name, income, expenses, extra = {}) => ({
  period, type, category_name: name, parent_name: null, bucket: null,
  total_income: income, total_expenses: expenses, net: income - expenses, total_saved: 0, ...extra,
});
const sub = (period, parent, name, income, expenses, extra) => row(period, 'subcategory', name, income, expenses, { parent_name: parent, ...extra });

const ROWS = [
  row('2026-08', 'total', null, 2000, 500),
  row('2026-08', 'category', 'Food', 0, 300),
  sub('2026-08', 'Food', 'Groceries', 0, 200),
  row('2026-08', 'category', 'Salary', 2000, 0),
  row('2026-08', 'category', 'Savings', 0, 200, { bucket: '20_savings', total_saved: 200 }),
  row('2026-09', 'total', null, 2050, 150),
  // £50 paid back by a friend lowers Eating Out rather than counting as income.
  row('2026-09', 'category', 'Food', 50, 120),
  sub('2026-09', 'Food', 'Eating Out', 50, 120),
  row('2026-09', 'category', 'Salary', 2000, 0),
  row('2026-09', 'category', 'Uncategorized', 0, 30),
];

describe('spendingReport', () => {
  const report = spendingReport(ROWS);

  it('has the same figures as the Overview for each month', () => {
    const overview = monthlyTotals(ROWS);
    report.months.forEach(({ month, ...figures }) => expect(figures).toEqual(overview[month]));
    expect(report.totals).toEqual({ income: 4000, expenses: 400, saved: 200, net: 3600 });
  });

  it('breaks spending down by category, largest first, with paybacks taken off', () => {
    expect(report.spending.map(c => [c.name, c.byMonth, c.total])).toEqual([
      ['Food', [300, 70], 370],
      ['Uncategorised', [0, 30], 30],
    ]);
    expect(report.spending[0].share).toBeCloseTo(0.925);
    expect(report.spending[0].lines.map(l => [l.sub, l.total])).toEqual([['Groceries', 200], [null, 100], ['Eating Out', 70]]);
  });

  it('keeps savings apart from spending and income', () => {
    expect(report.saved.map(c => [c.name, c.total])).toEqual([['Savings', 200]]);
    expect(report.income.map(c => [c.name, c.total])).toEqual([['Salary', 4000]]);
  });

  it('is empty when nothing happened', () => {
    expect(spendingReport([])).toEqual({
      months: [], totals: { income: 0, expenses: 0, saved: 0, net: 0 }, spending: [], income: [], saved: [],
    });
  });

  it('makes a CSV whose rows of each type add up to its total', () => {
    const { headers, rows } = spendingCsv(report);
    expect(headers).toEqual(['Type', 'Category', 'Subcategory', 'Aug 2026', 'Sept 2026', 'Total']);
    rows.forEach(r => expect(r).toHaveLength(headers.length));
    ['Spending', 'Income', 'Saved'].forEach(type => {
      const added = rows.filter(r => r[0] === type).reduce((s, r) => s + r.at(-1), 0);
      expect(added).toBeCloseTo(rows.find(r => r[0] === 'Total' && r[1] === type).at(-1));
    });
    expect(rows.at(-1)).toEqual(['Total', 'Net', null, 1700, 1900, 3600]);
  });
});

describe('periods', () => {
  it('offers the month, its year and the 12 months to it', () => {
    expect(periodChoices('2026-02', '2026-09').map(({ label, start_date, end_date }) => [label, start_date, end_date])).toEqual([
      ['February 2026', '2026-02-01', '2026-02-28'],
      ['2026 so far', '2026-01-01', '2026-12-31'],
      ['12 months, Mar 2025 to Feb 2026', '2025-03-01', '2026-02-28'],
    ]);
    expect(periodChoices('2025-02', '2026-09')[1].label).toBe('2025');
  });

  it('checks and names a range of dates', () => {
    expect(rangeError('', '2026-01-01')).toBe('Choose both dates');
    expect(rangeError('2026-01-02', '2026-01-01')).toBe('The end date is before the start date');
    expect(rangeError('2026-01-01', '2026-01-01')).toBeNull();
    expect(customPeriod('2026-04-06', '2026-09-30').label).toBe('6 April 2026 to 30 September 2026');
  });
});
