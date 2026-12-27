// The figures behind the Overview's exported summary. Counted exactly as on the Overview: netted
// per category within each month (see utils/spending.js), then added up over the months.
import { leafFlows, netIncome, netSpend, savedAmount } from '../../../utils/spending';
import { EMPTY_TOTALS, monthBounds, monthLabel, monthlyTotals, shiftMonth } from './dashboard';

const round2 = (n) => Math.round(n * 100) / 100;
const sum = (list, valueOf) => round2(list.reduce((total, item) => total + valueOf(item), 0));

const fullDate = (iso) => {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
};

/** The periods offered for a month on the Overview: [{ value, label, start_date, end_date }]. */
export function periodChoices(month, currentKey) {
  const year = month.slice(0, 4);
  const first = shiftMonth(month, -11);
  const short = { month: 'short', year: 'numeric' };
  return [
    { value: 'month', label: monthLabel(month), ...monthBounds(month) },
    {
      value: 'year',
      label: year === currentKey.slice(0, 4) ? `${year} so far` : year,
      start_date: `${year}-01-01`,
      end_date: `${year}-12-31`,
    },
    {
      value: '12-months',
      label: `12 months, ${monthLabel(first, short)} to ${monthLabel(month, short)}`,
      start_date: monthBounds(first).start_date,
      end_date: monthBounds(month).end_date,
    },
  ];
}

/** A chosen range of dates in the same shape. */
export const customPeriod = (start, end) => ({
  value: 'custom', label: start === end ? fullDate(start) : `${fullDate(start)} to ${fullDate(end)}`, start_date: start, end_date: end,
});

/** Why a range of dates can't be exported, or null. */
export function rangeError(start, end) {
  if (!start || !end) return 'Choose both dates';
  return end < start ? 'The end date is before the start date' : null;
}

const KINDS = { spending: netSpend, income: netIncome, saved: savedAmount };
const nameOf = (parent) => (parent === 'Uncategorized' ? 'Uncategorised' : parent);

/**
 * The summary endpoint's monthly rows as a report:
 *   months: [{ month, income, expenses, saved, net }], oldest first
 *   totals: the same figures for the whole period
 *   spending, income, saved: categories, largest first, as
 *     [{ name, byMonth, total, share, lines: [{ sub, byMonth, total, share }] }]
 * `sub` is null for what was filed on the category itself, and byMonth follows `months`.
 */
export function spendingReport(rows = []) {
  const totalsByMonth = monthlyTotals(rows);
  const keys = Object.keys(totalsByMonth).sort();
  const months = keys.map(month => ({ month, ...totalsByMonth[month] }));
  const totals = Object.fromEntries(Object.keys(EMPTY_TOTALS).map(k => [k, sum(months, m => m[k])]));

  const found = { spending: {}, income: {}, saved: {} };
  keys.forEach((key, i) => {
    leafFlows(rows.filter(r => r.period === key)).forEach(leaf => {
      (leaf.saving ? ['saved'] : ['spending', 'income']).forEach(kind => {
        const amount = KINDS[kind](leaf.flow);
        if (!amount) return;
        const category = (found[kind][leaf.parent] ??= {});
        const line = (category[leaf.sub ?? ''] ??= { sub: leaf.sub, byMonth: keys.map(() => 0) });
        line.byMonth[i] = round2(line.byMonth[i] + amount);
      });
    });
  });

  const categories = (kind, whole) => {
    const withTotal = (item) => {
      const total = sum(item.byMonth, v => v);
      return { ...item, total, share: whole > 0 ? total / whole : 0 };
    };
    const largestFirst = (a, b) => b.total - a.total;
    return Object.entries(found[kind]).map(([parent, byLine]) => {
      const lines = Object.values(byLine).map(withTotal).sort(largestFirst);
      return withTotal({ name: nameOf(parent), byMonth: keys.map((_, i) => sum(lines, l => l.byMonth[i])), lines });
    }).sort(largestFirst);
  };

  return {
    months,
    totals,
    spending: categories('spending', totals.expenses),
    income: categories('income', totals.income),
    saved: categories('saved', totals.saved),
  };
}

/**
 * One table for a spreadsheet: a row per category or subcategory with a column per month, then
 * the totals. No category row repeats another's money, so each type can be added up.
 */
export function spendingCsv(report) {
  const headers = ['Type', 'Category', 'Subcategory', ...report.months.map(m => monthLabel(m.month, { month: 'short', year: 'numeric' })), 'Total'];
  const lines = (type, categories) => categories.flatMap(c => c.lines.map(l => [type, c.name, l.sub, ...l.byMonth, l.total]));
  const total = (label, field) => ['Total', label, null, ...report.months.map(m => m[field]), report.totals[field]];
  return {
    headers,
    rows: [
      ...lines('Spending', report.spending),
      ...lines('Income', report.income),
      ...lines('Saved', report.saved),
      total('Spending', 'expenses'),
      total('Income', 'income'),
      total('Saved', 'saved'),
      total('Net', 'net'),
    ],
  };
}
