import { describe, expect, it, vi } from 'vitest';
import { loadTripExpenses, tripCategories, tripTransactions } from './tripReport';

const expense = (id, amount, extra = {}) => ({
  id, amount, date: '14/03/2026', description: `T${id}`, is_income: false, splits: [],
  category_metadata: { full_path: 'Travel > Hotels' }, ...extra,
});

describe('tripTransactions', () => {
  it('counts money back as negative and only this trip’s parts of a split', () => {
    const lines = tripTransactions([
      expense(1, 380),
      expense(2, 100, {
        splits: [
          { id: 5, amount: 60, holiday_id: 1, category_path: 'Eating Out' },
          { id: 6, amount: 40, holiday_id: null, category_path: 'Groceries' },
        ],
      }),
      // One payback, for a purchase on the trip.
      expense(3, 25, { is_income: true, splits: [{ id: 7, amount: 25, holiday_id: 1, category_path: 'Uncategorized' }] }),
    ], 1);
    expect(lines.map(l => [l.key, l.category, l.subcategory, l.amount])).toEqual([
      ['1', 'Travel', 'Hotels', 380],
      ['2-5', 'Eating Out', null, 60],
      ['3-7', 'Uncategorised', null, -25],
    ]);
  });
});

describe('tripCategories', () => {
  const breakdown = [
    { key: 'a', name: 'Hotels', parentName: 'Travel', value: 300 },
    { key: 'b', name: 'Groceries', parentName: null, value: 100 },
  ];

  it('names each category with its share', () => {
    expect(tripCategories(breakdown, 400)).toEqual({
      items: [
        { key: 'a', category: 'Travel', subcategory: 'Hotels', amount: 300, share: 0.75 },
        { key: 'b', category: 'Groceries', subcategory: null, amount: 100, share: 0.25 },
      ],
      paidBack: 0,
    });
  });

  it('shows what else was paid back, so the rows reach the trip’s total', () => {
    expect(tripCategories(breakdown, 350).paidBack).toBe(-50);
  });
});

it('loadTripExpenses reads every page', async () => {
  const getAll = vi.fn()
    .mockResolvedValueOnce({ items: [1, 2], total_count: 3 })
    .mockResolvedValueOnce({ items: [3], total_count: 3 });
  expect(await loadTripExpenses(getAll, 4)).toEqual([1, 2, 3]);
  expect(getAll).toHaveBeenLastCalledWith({ holiday_id: 4, sort_date: 'asc', skip: 2, limit: 500 });
});
