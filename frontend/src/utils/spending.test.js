import { describe, it, expect } from 'vitest';
import { flowOf, leafFlows, netIncome, netSpend, spendByParent } from './spending';

const cat = (name, out, inn = 0) => ({ type: 'category', category_name: name, total_expenses: out, total_income: inn });
const sub = (name, parent, out, inn = 0) => ({ type: 'subcategory', category_name: name, parent_name: parent, total_expenses: out, total_income: inn });

describe('netSpend / netIncome', () => {
  it('nets money back off spending, never below zero', () => {
    expect(netSpend({ out: 120, in: 40 })).toBe(80);
    expect(netSpend({ out: 0, in: 4200 })).toBe(0);
    expect(netIncome({ out: 0, in: 4200 })).toBe(4200);
    expect(netIncome({ out: 120, in: 40 })).toBe(0);
    expect(flowOf({ total_expenses: '12.5', total_income: null })).toEqual({ out: 12.5, in: 0 });
  });
});

describe('leafFlows', () => {
  it('splits each parent into its subcategories plus what was filed on the parent itself', () => {
    const leaves = leafFlows([
      cat('Food', 230, 40), sub('Groceries', 'Food', 150), sub('Coffee', 'Food', 50, 40),
      cat('Uncategorized', 12),
    ]);
    expect(leaves).toEqual([
      { parent: 'Food', sub: 'Groceries', flow: { out: 150, in: 0 } },
      { parent: 'Food', sub: 'Coffee', flow: { out: 50, in: 40 } },
      { parent: 'Food', sub: null, flow: { out: 30, in: 0 } },
      { parent: 'Uncategorized', sub: null, flow: { out: 12, in: 0 } },
    ]);
  });

  it('nets per leaf, so a payback in one subcategory can’t hide spending in another', () => {
    // Coffee £50 with £60 paid back: Coffee is £0, and Groceries keeps its £150.
    expect(spendByParent([cat('Food', 200, 60), sub('Groceries', 'Food', 150), sub('Coffee', 'Food', 50, 60)]))
      .toEqual({ Food: 150 });
  });

  it('cancels both sides of a transfer filed in one category', () => {
    expect(spendByParent([cat('Transfers', 500, 500)])).toEqual({ Transfers: 0 });
  });
});
