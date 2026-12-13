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

const num = (v) => Number(v) || 0;
const round2 = (n) => Math.round(n * 100) / 100;

export const EMPTY_FLOW = Object.freeze({ out: 0, in: 0 });

/** Money out and in from a summary row. */
export const flowOf = (row) => ({ out: num(row?.total_expenses), in: num(row?.total_income) });

export const addFlows = (a, b) => ({ out: a.out + b.out, in: a.in + b.in });
export const subtractFlows = (a, b) => ({ out: round2(a.out - b.out), in: round2(a.in - b.in) });

/** Spending from a flow: money out net of money back, never negative. */
export const netSpend = (flow) => round2(Math.max(0, flow.out - flow.in));

/** Income from a flow: money in beyond what went out, never negative. */
export const netIncome = (flow) => round2(Math.max(0, flow.in - flow.out));

/**
 * The leaves of one period's summary rows: each subcategory, plus the part of each parent
 * category filed on the parent itself. Returns [{ parent, sub, flow }] (sub is null for the
 * parent's own part). Rows are the summary endpoint's category and subcategory rows.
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
    subs.forEach(s => leaves.push({ parent, sub: s.category_name, flow: flowOf(s) }));
    const inSubs = subs.reduce((acc, s) => addFlows(acc, flowOf(s)), EMPTY_FLOW);
    const direct = subtractFlows(flowOf(r), inSubs);
    if (direct.out !== 0 || direct.in !== 0) leaves.push({ parent, sub: null, flow: direct });
  });
  return leaves;
}

/** Spending per parent category for one period's rows: { name: amount }. */
export function spendByParent(rows) {
  const out = {};
  leafFlows(rows).forEach(l => { out[l.parent] = round2((out[l.parent] || 0) + netSpend(l.flow)); });
  return out;
}
