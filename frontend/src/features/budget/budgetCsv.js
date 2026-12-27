// The Budget page's figures as one table for a spreadsheet: budget against spending for the
// month, year or range on screen.
import { periodGroups } from './budgetMath';
import { monthLabel } from '../dashboard/utils/dashboard';

const round2 = (n) => Math.round(n * 100) / 100;

/**
 * { headers, rows }. The Row column tells the kinds apart, so only "Category" rows need adding
 * up: the totals and the whole-category budgets count the same spending again. One month has
 * what's left of each budget; several have a column each, the average so far, and how many
 * months went over. Months still to come are blank.
 */
export function budgetCsv({ categories, budgets = {}, months, data, showEmpty, currentKey }) {
  const single = months.length === 1;
  const { groups, byMonth, total } = periodGroups({ categories, budgets, months, data, showEmpty });
  const elapsed = months.filter(mk => mk <= currentKey).length;

  // `compare` is off for buckets: their budget only covers the categories that have one, so
  // setting all of the bucket's spending against it would look like overspending.
  const figures = (limit, item, compare = true) => {
    const budget = limit > 0 ? limit : null;
    if (single) return [budget, item.total, budget === null || !compare ? null : round2(budget - item.total)];
    return [
      budget,
      ...item.byMonth.map((v, i) => (v === 0 && months[i] > currentKey ? null : v)),
      item.total,
      elapsed ? round2(item.total / elapsed) : null,
      budget === null || !compare ? null : item.byMonth.filter(v => v > budget).length,
    ];
  };

  const lines = groups.flatMap(g => g.lines);
  const wholes = categories
    .filter(c => c.subcategories?.length && budgets[c.id]?.amount > 0)
    .map(c => {
      const mine = lines.filter(l => l.parentName === c.name);
      const spent = months.map((_, i) => round2(mine.reduce((s, l) => s + l.byMonth[i], 0)));
      return { id: c.id, name: c.name, byMonth: spent, total: round2(spent.reduce((a, b) => a + b, 0)) };
    });

  return {
    headers: [
      'Row', 'Bucket', 'Category', 'Subcategory', 'Monthly budget',
      ...(single
        ? [`Spent in ${monthLabel(months[0])}`, 'Budget left']
        : [...months.map(mk => monthLabel(mk, { month: 'short', year: 'numeric' })), 'Total', 'Average a month', 'Months over budget']),
    ],
    rows: [
      ...groups.flatMap(g => g.shown.map(l => [
        'Category', g.bucket.name, l.parentName ?? l.name, l.parentName ? l.name : null,
        ...figures(l.kind === 'direct' ? null : budgets[l.id]?.amount, l),
      ])),
      ...groups.map(g => ['Bucket total', g.bucket.name, null, null, ...figures(g.allocated, g, false)]),
      ['Total', 'Spending and savings', null, null, ...figures(null, { byMonth, total })],
      ...wholes.map(w => ['Whole-category budget', null, w.name, null, ...figures(budgets[w.id].amount, w)]),
    ],
  };
}

/** "sigmaspend-budget-2026-09", "…-2026" for a whole year or "…-2026-01-to-2026-06". */
export function budgetFileName(months) {
  const [first, last] = [months[0], months.at(-1)];
  const wholeYear = months.length === 12 && first.endsWith('-01');
  return `sigmaspend-budget-${first === last ? first : wholeYear ? first.slice(0, 4) : `${first}-to-${last}`}`;
}
