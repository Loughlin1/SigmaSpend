import { describe, it, expect } from 'vitest';
import { flowOf, leafFlows, netIncome, netSpend, savedAmount, spendByParent, splitSavings } from './spending';

const cat = (name, out, inn = 0) => ({ type: 'category', category_name: name, total_expenses: out, total_income: inn });
const sub = (name, parent, out, inn = 0) => ({ type: 'subcategory', category_name: name, parent_name: parent, total_expenses: out, total_income: inn });

describe('netSpend / netIncome', () => {
  it('nets money back off spending, never below zero', () => {
    expect(netSpend({ out: 120, in: 40 })).toBe(80);
    expect(netSpend({ out: 0, in: 4200 })).toBe(0);
    expect(netIncome({ out: 0, in: 4200 })).toBe(4200);
    expect(netIncome({ out: 120, in: 40 })).toBe(0);
    expect(flowOf({ total_expenses: '12.5', total_income: null })).toEqual({ out: 12.5, in: 0, saved: 0 });
  });
});

describe('leafFlows', () => {
  it('splits each parent into its subcategories plus what was filed on the parent itself', () => {
    const leaves = leafFlows([
      cat('Food', 230, 40), sub('Groceries', 'Food', 150), sub('Coffee', 'Food', 50, 40),
      cat('Uncategorized', 12),
    ]);
    expect(leaves).toEqual([
      { parent: 'Food', sub: 'Groceries', saving: false, flow: { out: 150, in: 0, saved: 0 } },
      { parent: 'Food', sub: 'Coffee', saving: false, flow: { out: 50, in: 40, saved: 0 } },
      { parent: 'Food', sub: null, saving: false, flow: { out: 30, in: 0, saved: 0 } },
      { parent: 'Uncategorized', sub: null, saving: false, flow: { out: 12, in: 0, saved: 0 } },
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

describe('savings', () => {
  const saving = (row, saved = 0) => ({ ...row, bucket: '20_savings', total_saved: saved });

  it('leaves the Savings bucket out of spending, by each subcategory\'s own bucket', () => {
    const rows = [
      cat('Savings', 810), saving(sub('Emergency Fund', 'Savings', 500)),
      saving(sub('Investments', 'Savings', 300)), sub('Account fees', 'Savings', 10),
    ];
    expect(spendByParent(rows)).toEqual({ Savings: 10 });
  });

  it('takes what was saved from the summary, negative when more came out', () => {
    expect(savedAmount(flowOf(saving(cat('ISA', 500, 500), 500)))).toBe(500);
    expect(savedAmount(flowOf(saving(cat('ISA', 200, 200), -200)))).toBe(-200);
  });

  it('splits rows into spending and saving, period by period', () => {
    const at = (period, row) => ({ ...row, period });
    const total = { type: 'total', category_name: null, total_expenses: 910, total_income: 2500, total_saved: 100 };
    const { spending, saving: saved } = splitSavings([
      at('2026-08', cat('Food', 50)),
      at('2026-09', total),
      at('2026-09', cat('Salary', 0, 2000)),
      at('2026-09', cat('Food', 100)),
      at('2026-09', { ...cat('Savings', 810, 500), total_saved: 100 }),
      at('2026-09', saving(sub('Emergency Fund', 'Savings', 500, 500), -200)),
      at('2026-09', saving(sub('Investments', 'Savings', 300), 300)),
      at('2026-09', sub('Account fees', 'Savings', 10)),
    ]);
    const brief = (rows) => rows.map(r => [r.period, r.type, r.category_name, r.total_expenses, r.total_income]);
    expect(brief(spending)).toEqual([
      ['2026-08', 'category', 'Food', 50, 0],
      ['2026-09', 'total', null, 110, 2000],
      ['2026-09', 'category', 'Salary', 0, 2000],
      ['2026-09', 'category', 'Food', 100, 0],
      ['2026-09', 'category', 'Savings', 10, 0],
      ['2026-09', 'subcategory', 'Account fees', 10, 0],
    ]);
    expect(saved.map(r => [r.type, r.category_name, r.net])).toEqual([
      ['total', null, 100],
      ['category', 'Savings', 100],
      ['subcategory', 'Emergency Fund', -200],
      ['subcategory', 'Investments', 300],
    ]);
    expect(spending[1].net).toBe(1890);
  });
});
