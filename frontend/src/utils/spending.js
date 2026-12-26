// How spending is counted across the app (Overview, Budget).
//
// A category's spending is its money out minus any money that came back in to it, never
// below zero. So a friend paying you back for dinner, filed under Eating Out, lowers Eating
// Out; both sides of a transfer between your accounts, filed in the same category, cancel
// out; and a category that mostly receives money (a salary) counts as nothing spent rather
// than negative spending. Whatever is left over counts as income the same way, so
// income − spending is still exactly money in − money out.
//
// Netting happens per "leaf": each subcategory, plus whatever was filed on a parent category
// itself. A refund under Groceries therefore can't hide spending under Coffee.
//
// Categories in the Savings bucket are neither spending nor income: moving money to a savings
// or investment account is a transfer. What was moved in, less what was taken out, is counted
// separately, as saved; the backend works it out (services/savings.py), as it depends on which
// bank accounts are savings accounts. The bucket is each leaf's own (subcategories don't take their parent's), as on the Budget page.

export const SAVINGS_BUCKET = '20_savings';

const num = (v) => Number(v) || 0;
const round2 = (n) => Math.round(n * 100) / 100;

export const EMPTY_FLOW = Object.freeze({ out: 0, in: 0, saved: 0 });

/** Money out, in and saved from a summary row. */
export const flowOf = (row) => ({
  out: num(row?.total_expenses), in: num(row?.total_income), saved: num(row?.total_saved),
});

export const addFlows = (a, b) => ({ out: a.out + b.out, in: a.in + b.in, saved: a.saved + b.saved });
export const subtractFlows = (a, b) => ({
  out: round2(a.out - b.out), in: round2(a.in - b.in), saved: round2(a.saved - b.saved),
});

/** Spending from a flow: money out net of money back, never negative. */
export const netSpend = (flow) => round2(Math.max(0, flow.out - flow.in));

/** Income from a flow: money in beyond what went out, never negative. */
export const netIncome = (flow) => round2(Math.max(0, flow.in - flow.out));

/** Saved from a flow: negative when more was taken out than put in. */
export const savedAmount = (flow) => round2(flow.saved);

/**
 * The leaves of one period's summary rows: each subcategory, plus the part of each parent
 * category filed on the parent itself. Returns [{ parent, sub, saving, flow }] (sub is null for
 * the parent's own part; saving is true in the Savings bucket). Rows are the summary
 * endpoint's category and subcategory rows.
 */
export function leafFlows(rows = []) {
  const subsByParent = {};
  rows.forEach(r => {
    if (String(r.type).toLowerCase() !== 'subcategory') return;
    (subsByParent[r.parent_name] ??= []).push(r);
  });

  const leaves = [];
  rows.forEach(r => {
    if (String(r.type).toLowerCase() !== 'category') return;
    const parent = r.category_name || 'Uncategorized';
    const subs = subsByParent[parent] ?? [];
    subs.forEach(s => leaves.push({ parent, sub: s.category_name, saving: s.bucket === SAVINGS_BUCKET, flow: flowOf(s) }));
    const inSubs = subs.reduce((acc, s) => addFlows(acc, flowOf(s)), EMPTY_FLOW);
    const direct = subtractFlows(flowOf(r), inSubs);
    if (direct.out !== 0 || direct.in !== 0) {
      leaves.push({ parent, sub: null, saving: r.bucket === SAVINGS_BUCKET, flow: direct });
    }
  });
  return leaves;
}

/** Spending per parent category for one period's rows, savings left out: { name: amount }. */
export function spendByParent(rows) {
  const out = {};
  leafFlows(rows).filter(l => !l.saving).forEach(l => { out[l.parent] = round2((out[l.parent] || 0) + netSpend(l.flow)); });
  return out;
}

/**
 * Summary rows (any number of periods) as two sets of the same shape: `spending`, with savings
 * taken out of every category and total, and `saving`, where net is what was saved.
 */
export function splitSavings(rows = []) {
  const byPeriod = {};
  rows.forEach(r => { (byPeriod[r.period] ??= []).push(r); });

  const spending = [];
  const saving = [];
  const remake = (row, flow) => ({
    ...row, total_expenses: flow.out, total_income: flow.in, net: round2(flow.in - flow.out),
  });
  Object.values(byPeriod).forEach(periodRows => {
    const leaves = leafFlows(periodRows).filter(l => l.saving);
    periodRows.forEach(row => {
      const type = String(row.type).toLowerCase();
      const mine = leaves.filter(l => type === 'total'
        || (type === 'category' && l.parent === (row.category_name || 'Uncategorized'))
        || (type === 'subcategory' && l.sub === row.category_name));
      if (!mine.length) { spending.push(row); return; }
      const moved = mine.reduce((acc, l) => addFlows(acc, l.flow), EMPTY_FLOW);
      const rest = subtractFlows(flowOf(row), moved);
      if (rest.out !== 0 || rest.in !== 0) spending.push(remake(row, rest));
      const saved = round2(mine.reduce((s, l) => s + savedAmount(l.flow), 0));
      if (saved !== 0) saving.push({ ...row, net: saved });
    });
  });
  return { spending, saving };
}
