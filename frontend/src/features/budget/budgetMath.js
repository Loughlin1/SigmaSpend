// Pure helpers behind the Budget page. Spending comes from the summary endpoint as money out
// and in per category: { categoryName: { out, in } } (parents include their subcategories) and
// { subcategoryName: { out, in } }.
import { BUCKETS } from './budgetConstants';
import { EMPTY_FLOW, SAVINGS_BUCKET, addFlows, netSpend, savedAmount, subtractFlows } from '../../utils/spending';

const round2 = (n) => Math.round(n * 100) / 100;

/**
 * The lines the budget is planned on. A category with subcategories is planned per
 * subcategory, plus a line for anything filed on the parent itself; a category without
 * subcategories is one line. Each line knows how to read its spending from summary totals.
 */
export function budgetLines(categories = []) {
  const lines = [];
  for (const cat of categories) {
    if (cat.parent_id) continue;
    const icon = cat.icon || '📁';
    const subs = cat.subcategories ?? [];
    if (subs.length) {
      subs.forEach(sub => lines.push({
        id: sub.id, key: `sub-${sub.id}`, name: sub.name, parentName: cat.name, icon,
        bucket: sub.bucket || '', categoryFilter: sub.name, kind: 'sub',
      }));
      lines.push({
        id: cat.id, key: `direct-${cat.id}`, name: 'No subcategory', parentName: cat.name, icon,
        bucket: cat.bucket || '', categoryFilter: `${cat.name}::direct`, kind: 'direct',
        subNames: subs.map(s => s.name),
      });
    } else {
      lines.push({
        id: cat.id, key: `cat-${cat.id}`, name: cat.name, parentName: null, icon,
        bucket: cat.bucket || '', categoryFilter: cat.name, kind: 'cat',
      });
    }
  }
  return lines;
}

/** A line's money out and in, given category and subcategory flows for one period. */
export function lineFlow(line, catFlows = {}, subFlows = {}) {
  if (line.kind === 'sub') return subFlows[line.name] ?? EMPTY_FLOW;
  if (line.kind === 'cat') return catFlows[line.name] ?? EMPTY_FLOW;
  const inSubs = line.subNames.reduce((acc, n) => addFlows(acc, subFlows[n] ?? EMPTY_FLOW), EMPTY_FLOW);
  return subtractFlows(catFlows[line.parentName] ?? EMPTY_FLOW, inSubs);
}

/**
 * A line's spending. Money that came back in to the same category (a payback, the other side
 * of a transfer) is netted off, never below zero. Savings-bucket lines are the exception: they
 * count what you put in to savings less what you took out, so they can be negative.
 */
export function lineSpent(line, catFlows, subFlows) {
  const flow = lineFlow(line, catFlows, subFlows);
  return line.bucket === SAVINGS_BUCKET ? savedAmount(flow) : netSpend(flow);
}

/** Lines with their spending for one period. "No subcategory" lines are dropped when empty. */
export function linesWithSpent(categories, catFlows, subFlows) {
  return budgetLines(categories)
    .map(line => ({ ...line, spent: lineSpent(line, catFlows, subFlows) }))
    .filter(line => line.kind !== 'direct' || line.spent !== 0);
}

/**
 * Categories with subcategories, each with its total spending (the sum of its lines). A
 * budget saved on such a parent covers the whole category, as on the Overview. These are
 * kept apart from the lines so bucket totals never count the same spending twice.
 */
export function wholeCategories(categories = [], lines = []) {
  return categories
    .filter(cat => !cat.parent_id && (cat.subcategories ?? []).length > 0)
    .map(cat => ({
      id: cat.id,
      key: `whole-${cat.id}`,
      name: cat.name,
      icon: cat.icon || '📁',
      subCount: cat.subcategories.length,
      categoryFilter: cat.name,
      spent: round2(lines.filter(l => l.parentName === cat.name).reduce((s, l) => s + l.spent, 0)),
    }));
}

/** Spending per bucket key ('' for lines that aren't in a bucket). */
export function bucketTotals(lines) {
  const totals = { '': 0 };
  BUCKETS.forEach(b => { totals[b.key] = 0; });
  lines.forEach(l => { totals[l.bucket in totals ? l.bucket : ''] += l.spent; });
  Object.keys(totals).forEach(k => { totals[k] = round2(totals[k]); });
  return totals;
}

/**
 * How much of take-home pay was used across the buckets. A month that took more out of savings
 * than it put in counts nothing for Savings: the withdrawal doesn't make spending any smaller.
 */
export const planSpent = (totals) => round2(BUCKETS.reduce((s, b) => s + Math.max(0, totals[b.key]), 0));

/** A bucket's monthly target: the amount you set, or its share of take-home pay. */
export function bucketTarget(bucket, bucketBudgets = {}, income = 0) {
  const custom = Number(bucketBudgets[bucket.key]);
  if (custom > 0) return { amount: custom, custom: true };
  return { amount: round2((Number(income) || 0) * bucket.share), custom: false };
}

/** The same thresholds as the Overview's budget card. */
export function budgetStatus(spent, limit) {
  if (!(limit > 0)) return 'none';
  const ratio = spent / limit;
  if (ratio > 1) return 'over';
  if (ratio >= 0.85) return 'near';
  return 'ok';
}

/** Category and subcategory flows for one month, from the per-month maps. */
export function monthSlice(map = {}, monthKey) {
  const out = {};
  Object.entries(map).forEach(([name, byMonth]) => { out[name] = byMonth[monthKey] ?? EMPTY_FLOW; });
  return out;
}

/** "YYYY-MM" keys from start to end inclusive (in either order). */
export function monthRange(a, b) {
  const [start, end] = a <= b ? [a, b] : [b, a];
  const months = [];
  let [y, m] = start.split('-').map(Number);
  const [ey, em] = end.split('-').map(Number);
  while (y < ey || (y === ey && m <= em)) {
    months.push(`${y}-${String(m).padStart(2, '0')}`);
    m += 1;
    if (m > 12) { m = 1; y += 1; }
  }
  return months;
}
