// src/features/dashboard/utils/dashboard.js
// Pure helpers behind the Overview dashboard. Months are "YYYY-MM" keys in local time.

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

// Monthly totals from the summary's "total" rows: { "2026-09": { income, expenses, net } }.
export function monthlyTotals(rows = []) {
  const totals = {};
  rows.forEach(row => {
    if (String(row.type).toLowerCase() !== 'total') return;
    totals[row.period] = {
      income: num(row.total_income),
      expenses: num(row.total_expenses),
      net: num(row.net),
    };
  });
  return totals;
}

export const EMPTY_TOTALS = Object.freeze({ income: 0, expenses: 0, net: 0 });

const hasActivity = (t) => !!t && (t.income > 0 || t.expenses > 0);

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
  const all = rows
    .filter(r => r.period === monthKey && String(r.type).toLowerCase() === 'category' && num(r.total_expenses) > 0)
    .map(r => ({ name: r.category_name || 'Uncategorized', amount: num(r.total_expenses) }))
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

// Budget progress for a month, matching the Budget page: spent is the category's net
// outgoings (refunds count against it) and yearly budgets are spread evenly over 12 months.
export function budgetProgress(budgets = [], categories = [], rows = [], monthKey) {
  // Categories arrive as parents with nested `subcategories`; index every level by id.
  const byId = new Map();
  categories.forEach(c => {
    byId.set(c.id, c);
    (c.subcategories || []).forEach(s => {
      byId.set(s.id, { ...s, parent_id: s.parent_id ?? c.id, parent_name: s.parent_name ?? c.name });
    });
  });
  const spentFor = (cat) => {
    const isSub = cat.parent_id != null || cat.is_subcategory;
    const type = isSub ? 'subcategory' : 'category';
    const row = rows.find(r => r.period === monthKey
      && String(r.type).toLowerCase() === type
      && r.category_name === cat.name);
    return row ? -num(row.net) : 0;
  };

  return budgets
    .map(b => {
      const cat = byId.get(b.category_id);
      if (!cat) return null;
      const limit = b.period === 'yearly' ? num(b.amount) / 12 : num(b.amount);
      if (limit <= 0) return null;
      const spent = Math.max(0, spentFor(cat));
      const ratio = spent / limit;
      const status = ratio > 1 ? 'over' : ratio >= 0.85 ? 'near' : 'ok';
      return {
        categoryId: cat.id,
        name: cat.name,
        parentName: cat.parent_name || null,
        isSubcategory: cat.parent_id != null || !!cat.is_subcategory,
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
