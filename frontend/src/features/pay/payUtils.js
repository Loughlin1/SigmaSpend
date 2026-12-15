// src/features/pay/payUtils.js
// Helpers for the Pay page: a month-by-month timeline of pay and the change at each step.
import { monthLabel, shiftMonth } from '../dashboard/utils/dashboard';
import { payForMonth } from '../../utils/pay';

const num = (v) => (v === null || v === undefined || v === '' ? null : Number(v));

/** Pay periods newest first, each with the take-home change from the one before it. */
export function historyWithChanges(periods = []) {
  const sorted = [...periods].sort((a, b) => a.month.localeCompare(b.month));
  return sorted
    .map((p, i) => {
      const prev = sorted[i - 1];
      const net = num(p.monthly_net_income);
      const prevNet = prev ? num(prev.monthly_net_income) : null;
      return {
        ...p,
        netChange: prevNet !== null && net !== null ? net - prevNet : null,
        netChangePct: prevNet ? ((net - prevNet) / prevNet) * 100 : null,
      };
    })
    .reverse();
}

/** Hourly pay and tax share for one pay period. Any figure it can't work out is null. */
export function payFigures(p) {
  const net = num(p?.monthly_net_income);
  const gross = num(p?.monthly_gross_income);
  const hours = num(p?.monthly_hours);
  return {
    net,
    gross,
    hours,
    weeklyHours: hours ? (hours * 12) / 52 : null,
    hourlyNet: net && hours ? net / hours : null,
    hourlyGross: gross && hours ? gross / hours : null,
    deductions: net !== null && gross ? gross - net : null,
    deductionsPct: net !== null && gross ? ((gross - net) / gross) * 100 : null,
    yearlyNet: net !== null ? net * 12 : null,
    yearlyGross: gross ? gross * 12 : null,
  };
}

/**
 * Turns chosen category ids into what to look for in the monthly summary: parents match
 * 'category' rows (which include their subcategories), subcategories match 'subcategory'
 * rows. A subcategory whose parent is also chosen is left out so it isn't counted twice.
 * Returns { matches: [{ type, name }], names: [display name, ...] }.
 */
export function payCategoryMatches(categories = [], ids = []) {
  const chosen = new Set(ids.map(Number));
  const matches = [];
  for (const cat of categories.filter(c => !c.parent_id)) {
    if (chosen.has(cat.id)) {
      matches.push({ type: 'category', name: cat.name });
      continue;
    }
    for (const sub of cat.subcategories || []) {
      if (chosen.has(sub.id)) matches.push({ type: 'subcategory', name: sub.name, parent: cat.name });
    }
  }
  return { matches, names: matches.map(m => m.name) };
}

/** Most sources shown on their own; any more are added together as "Other". */
export const MAX_PAY_SOURCES = 6;

/**
 * The pay sources to chart, biggest first by money in across `rows` (ties keep the order
 * they were chosen in). Each source has a key by position (s0, s1, …) and a `colour` index
 * that follows the order they were chosen in, so a source keeps its colour when the order
 * changes. Any past MAX_PAY_SOURCES (the smallest) share one "Other" source.
 */
export function paySources(matches = [], rows = []) {
  const totals = new Map();
  for (const row of rows) {
    const id = `${String(row.type).toLowerCase()}|${row.category_name}`;
    totals.set(id, (totals.get(id) ?? 0) + (Number(row.total_income) || 0));
  }
  const ranked = matches
    .map((m, chosen) => ({ m, chosen, total: totals.get(`${m.type}|${m.name}`) ?? 0 }))
    .sort((a, b) => b.total - a.total || a.chosen - b.chosen);
  const own = ranked.slice(0, MAX_PAY_SOURCES);
  const byChoice = own.map(r => r.chosen).sort((a, b) => a - b);
  const sources = own.map((r, i) => ({
    key: `s${i}`, label: r.m.name, names: [r.m.name], matches: [r.m], colour: byChoice.indexOf(r.chosen),
  }));
  const rest = ranked.slice(MAX_PAY_SOURCES).map(r => r.m);
  if (rest.length) sources.push({ key: 'other', label: 'Other', names: rest.map(m => m.name), matches: rest, colour: null });
  return sources;
}

/** Money in per month and source: { 'YYYY-MM': { s0: £, s1: £, … } }. */
export function payReceivedBySource(rows = [], sources = []) {
  const keyFor = new Map();
  for (const src of sources) for (const m of src.matches) keyFor.set(`${m.type}|${m.name}`, src.key);
  const totals = {};
  for (const row of rows) {
    const key = keyFor.get(`${String(row.type).toLowerCase()}|${row.category_name}`);
    if (!key) continue;
    const month = (totals[row.period] ??= {});
    month[key] = (month[key] ?? 0) + (Number(row.total_income) || 0);
  }
  return totals;
}

/**
 * One point per month in `months`: pay received from each source (s0, s1, …), the total,
 * the take-home your pay history expected that month, and the difference.
 */
export function payReceivedSeries(months = [], bySource = {}, periods = [], sources = []) {
  return months.map(key => {
    const expected = num(payForMonth(periods, key)?.monthly_net_income);
    const point = { key, label: monthLabel(key, { month: 'short', year: '2-digit' }) };
    let received = 0;
    for (const src of sources) {
      const amount = bySource[key]?.[src.key] ?? 0;
      point[src.key] = amount;
      received += amount;
    }
    return { ...point, received, expected, difference: expected !== null ? received - expected : null };
  });
}

/** The months to show pay received for: the last 12, or back to the first pay change (up to 36). */
export function payReceivedMonths(periods = [], currentMonth) {
  const firstChange = periods.length ? [...periods].map(p => p.month).sort()[0] : null;
  let start = shiftMonth(currentMonth, -11);
  if (firstChange && firstChange < start) start = firstChange;
  const earliest = shiftMonth(currentMonth, -35);
  if (start < earliest) start = earliest;
  const months = [];
  for (let key = start; key <= currentMonth; key = shiftMonth(key, 1)) months.push(key);
  return months;
}
