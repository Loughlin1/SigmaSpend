// src/features/dashboard/utils/dashboard.js
// Pure helpers behind the Overview dashboard. Months are "YYYY-MM" keys in local time.

import { SAVINGS_BUCKET, leafFlows, netIncome, netSpend, savedAmount, spendByParent } from '../../../utils/spending';

const pad = (n) => String(n).padStart(2, '0');

export const toMonthKey = (date) => `${date.getFullYear()}-${pad(date.getMonth() + 1)}`;

export const isMonthKey = (value) => typeof value === 'string' && /^\d{4}-(0[1-9]|1[0-2])$/.test(value);

export function shiftMonth(key, delta) {
  const [y, m] = key.split('-').map(Number);
  return toMonthKey(new Date(y, m - 1 + delta, 1));
}

export function monthBounds(key) {
  const [y, m] = key.split('-').map(Number);
  const lastDay = new Date(y, m, 0).getDate();
  return { start_date: `${key}-01`, end_date: `${key}-${pad(lastDay)}` };
}

export function monthLabel(key, options = { month: 'long', year: 'numeric' }) {
  const [y, m] = key.split('-').map(Number);
  return new Date(y, m - 1, 1).toLocaleDateString('en-GB', options);
}

// The `count` month keys ending at (and including) `endKey`, oldest first.
export function monthWindow(endKey, count = 12) {
  return Array.from({ length: count }, (_, i) => shiftMonth(endKey, i - (count - 1)));
}

const num = (v) => Number(v) || 0;
const round2 = (n) => Math.round(n * 100) / 100;

const rowsByPeriod = (rows) => {
  const by = {};
  rows.forEach(r => { (by[r.period] ??= []).push(r); });
  return by;
};

// Monthly totals: { "2026-09": { income, expenses, saved, net } }. Spending and income are netted per
// category (see utils/spending.js), so paybacks lower spending instead of counting as income,
// and transfers between your own accounts filed in one category don't inflate either. Money
// moved in or out of savings is neither: what was put in, less what was taken out, is `saved`. Net is income − spending,
// so it includes whatever was saved. A month with no category rows falls back to its raw totals.
export function monthlyTotals(rows = []) {
  const totals = {};
  Object.entries(rowsByPeriod(rows)).forEach(([period, periodRows]) => {
    const leaves = leafFlows(periodRows);
    if (leaves.length) {
      const sum = (list, amountOf) => round2(list.reduce((s, l) => s + amountOf(l.flow), 0));
      const rest = leaves.filter(l => !l.saving);
      const expenses = sum(rest, netSpend);
      const income = sum(rest, netIncome);
      const saved = sum(leaves.filter(l => l.saving), savedAmount);
      totals[period] = { income, expenses, saved, net: round2(income - expenses) };
      return;
    }
    const total = periodRows.find(r => String(r.type).toLowerCase() === 'total');
    if (total) totals[period] = { income: num(total.total_income), expenses: num(total.total_expenses), saved: 0, net: num(total.net) };
  });
  return totals;
}

export const EMPTY_TOTALS = Object.freeze({ income: 0, expenses: 0, saved: 0, net: 0 });

const hasActivity = (t) => !!t && (t.income > 0 || t.expenses > 0 || t.saved !== 0);

// Show the current month, unless it has nothing in it yet (e.g. the 1st, or before the
// statement is imported): then the most recent month that does.
export function pickDefaultMonth(totals, currentKey) {
  if (hasActivity(totals[currentKey])) return currentKey;
  const latest = Object.keys(totals)
    .filter(k => k <= currentKey && hasActivity(totals[k]))
    .sort()
    .at(-1);
  return latest ?? currentKey;
}

// Percentage change from `previous` to `current`; null when there's nothing to compare with.
export function percentChange(current, previous) {
  if (!previous) return null;
  return ((current - previous) / previous) * 100;
}

// Where the money went in a month: parent categories by spending, largest first.
export function topCategories(rows = [], monthKey, limit = 5) {
  const all = Object.entries(spendByParent(rows.filter(r => r.period === monthKey)))
    .filter(([, amount]) => amount > 0)
    .map(([name, amount]) => ({ name, amount }))
    .sort((a, b) => b.amount - a.amount);
  const total = all.reduce((s, c) => s + c.amount, 0);
  const items = all.slice(0, limit).map(c => ({ ...c, share: total ? c.amount / total : 0 }));
  const rest = all.slice(limit);
  return {
    items,
    total,
    other: { count: rest.length, amount: rest.reduce((s, c) => s + c.amount, 0) },
  };
}

// Budget progress for a month, matching the Budget page: spent is the category's money out
// net of money back (see utils/spending.js) and yearly budgets are spread evenly over 12 months.
// In the Savings bucket it's what was saved, and the budget is a target to reach (`isSaving`).
export function budgetProgress(budgets = [], categories = [], rows = [], monthKey) {
  // Categories arrive as parents with nested `subcategories`; index every level by id.
  const byId = new Map();
  categories.forEach(c => {
    byId.set(c.id, c);
    (c.subcategories || []).forEach(s => {
      byId.set(s.id, { ...s, parent_id: s.parent_id ?? c.id, parent_name: s.parent_name ?? c.name });
    });
  });
  const monthRows = rows.filter(r => r.period === monthKey);
  const leaves = leafFlows(monthRows);
  const spentFor = (cat) => {
    const isSub = cat.parent_id != null || cat.is_subcategory;
    return round2(leaves
      .filter(l => (isSub ? l.sub : l.parent) === cat.name)
      .reduce((s, l) => s + (l.saving ? savedAmount(l.flow) : netSpend(l.flow)), 0));
  };
  // A whole-category budget is a savings target only if everything in it is savings.
  const isSaving = (cat) => (cat.subcategories?.length ? cat.subcategories : [cat])
    .every(c => c.bucket === SAVINGS_BUCKET);

  return budgets
    .map(b => {
      const cat = byId.get(b.category_id);
      if (!cat) return null;
      const limit = b.period === 'yearly' ? num(b.amount) / 12 : num(b.amount);
      if (limit <= 0) return null;
      const spent = spentFor(cat);
      const ratio = spent / limit;
      const status = ratio > 1 ? 'over' : ratio >= 0.85 ? 'near' : 'ok';
      return {
        categoryId: cat.id,
        name: cat.name,
        parentName: cat.parent_name || null,
        isSubcategory: cat.parent_id != null || !!cat.is_subcategory,
        isSaving: isSaving(cat),
        period: b.period,
        limit,
        spent,
        ratio,
        status,
      };
    })
    .filter(Boolean)
    .sort((a, b) => b.ratio - a.ratio);
}

const gbp = (decimals) => new Intl.NumberFormat('en-GB', {
  style: 'currency', currency: 'GBP', minimumFractionDigits: decimals, maximumFractionDigits: decimals,
});
const GBP0 = gbp(0);
const GBP2 = gbp(2);

// "£1,234", or "£12.50" with decimals; negatives use a true minus sign.
export function formatGBP(value, { decimals = 0, signed = false } = {}) {
  const n = num(value);
  const body = (decimals ? GBP2 : GBP0).format(Math.abs(n));
  if (n < 0) return `−${body}`;
  return signed && n > 0 ? `+${body}` : body;
}

// Compact axis labels: £800, £1.2k, £15k.
export function formatGBPCompact(value) {
  const n = Math.abs(num(value));
  if (n >= 10000) return `£${Math.round(n / 1000)}k`;
  if (n >= 1000) return `£${(n / 1000).toFixed(1).replace(/\.0$/, '')}k`;
  return `£${Math.round(n)}`;
}
