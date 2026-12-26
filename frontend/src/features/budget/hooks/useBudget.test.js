import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, act, waitFor } from '@testing-library/react';
import useBudget from './useBudget';
import { expenseApi, budgetApi, bucketBudgetApi, payApi, categoryApi } from '../../../api/client';

vi.mock('../../../api/client', () => ({
  expenseApi: { getSummary: vi.fn() },
  budgetApi: { getAll: vi.fn(), upsert: vi.fn(), delete: vi.fn() },
  bucketBudgetApi: { getAll: vi.fn(), upsert: vi.fn(), delete: vi.fn() },
  payApi: { list: vi.fn() },
  categoryApi: { updateBucket: vi.fn() },
}));

vi.mock('../../../utils/calendarUtils', () => ({
  getLastMonthBounds: () => ({ start: '2024-01-01', end: '2024-01-31' }),
}));

describe('useBudget', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    budgetApi.getAll.mockResolvedValue([]);
    bucketBudgetApi.getAll.mockResolvedValue([]);
    payApi.list.mockResolvedValue([]);
    expenseApi.getSummary.mockResolvedValue([]);
  });

  it('initialises with default empty state', async () => {
    const { result } = renderHook(() => useBudget());
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.budgets).toEqual({});
    expect(result.current.bucketBudgets).toEqual({});
    expect(result.current.payPeriods).toEqual([]);
  });

  it('fetchBudgets maps budget list to a category_id keyed object', async () => {
    budgetApi.getAll.mockResolvedValueOnce([
      { category_id: 1, amount: 200, period: 'monthly' },
    ]);
    const { result } = renderHook(() => useBudget());
    await waitFor(() => expect(result.current.budgets[1]).toBeDefined());
    expect(result.current.budgets[1]).toEqual({ amount: 200, period: 'monthly' });
  });

  it('fetchBucketBudgets maps bucket list to bucket_key keyed object', async () => {
    bucketBudgetApi.getAll.mockResolvedValueOnce([
      { bucket_key: '50_needs', amount: '1500' },
    ]);
    const { result } = renderHook(() => useBudget());
    await waitFor(() => expect(result.current.bucketBudgets['50_needs']).toBeDefined());
    expect(result.current.bucketBudgets['50_needs']).toBe(1500);
  });

  it('loads the pay history', async () => {
    payApi.list.mockResolvedValueOnce([{ month: '2026-01', monthly_net_income: 3500 }]);
    const { result } = renderHook(() => useBudget());
    await waitFor(() => expect(result.current.payPeriods).toHaveLength(1));
  });

  it('updateBudget calls budgetApi.upsert with parsed amount', async () => {
    budgetApi.upsert.mockResolvedValueOnce({});
    const { result } = renderHook(() => useBudget());
    await waitFor(() => expect(result.current.loading).toBe(false));

    await act(async () => {
      await result.current.updateBudget(1, '250', 'monthly');
    });

    expect(budgetApi.upsert).toHaveBeenCalledWith(1, { amount: 250, period: 'monthly' });
  });

  it('updateBudget deletes budget when amount is empty', async () => {
    budgetApi.delete.mockResolvedValueOnce({});
    const { result } = renderHook(() => useBudget());
    await waitFor(() => expect(result.current.loading).toBe(false));

    await act(async () => {
      await result.current.updateBudget(1, '');
    });

    expect(budgetApi.delete).toHaveBeenCalledWith(1);
  });

  it('updateBucketBudget calls bucketBudgetApi.upsert', async () => {
    bucketBudgetApi.upsert.mockResolvedValueOnce({});
    const { result } = renderHook(() => useBudget());
    await waitFor(() => expect(result.current.loading).toBe(false));

    await act(async () => {
      await result.current.updateBucketBudget('30_wants', '800');
    });

    expect(bucketBudgetApi.upsert).toHaveBeenCalledWith('30_wants', 800);
  });

  it('updateBucketBudget deletes when amount is empty', async () => {
    bucketBudgetApi.delete.mockResolvedValueOnce({});
    const { result } = renderHook(() => useBudget());
    await waitFor(() => expect(result.current.loading).toBe(false));

    await act(async () => {
      await result.current.updateBucketBudget('50_needs', '');
    });

    expect(bucketBudgetApi.delete).toHaveBeenCalledWith('50_needs');
  });

  it('updateBucket calls categoryApi.updateBucket', async () => {
    categoryApi.updateBucket.mockResolvedValueOnce({});
    const { result } = renderHook(() => useBudget());
    await waitFor(() => expect(result.current.loading).toBe(false));

    await act(async () => {
      await result.current.updateBucket(1, '50_needs');
    });

    expect(categoryApi.updateBucket).toHaveBeenCalledWith(1, '50_needs');
  });

  it('fetchActuals calls getSummary and populates actuals map', async () => {
    // The hook auto-fetches on mount (first call returns []), then we call again
    expenseApi.getSummary
      .mockResolvedValueOnce([])  // mount auto-fetch
      .mockResolvedValueOnce([{ type: 'category', category_name: 'Food', total_income: 0, total_expenses: 200, net: -200 }]);

    const { result } = renderHook(() => useBudget());
    await waitFor(() => expect(result.current.loading).toBe(false));

    await act(async () => {
      await result.current.fetchActuals();
    });

    expect(result.current.actuals['Food']).toEqual({ out: 200, in: 0, saved: 0 });
  });

  it('keeps money out and money in per category, for the page to net', async () => {
    expenseApi.getSummary
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([
        { type: 'category', category_name: 'Income', total_income: 4715, total_expenses: 0, net: 4715 },
        { type: 'subcategory', category_name: 'Emergency Fund', total_income: 500, total_expenses: 500, net: 0, total_saved: 500 },
        { type: 'category', category_name: 'Groceries', total_income: 10, total_expenses: 174, net: -164 },
      ]);
    const { result } = renderHook(() => useBudget());
    await waitFor(() => expect(result.current.loading).toBe(false));
    await act(async () => { await result.current.fetchActuals(); });

    expect(result.current.actuals.Income).toEqual({ out: 0, in: 4715, saved: 0 });
    expect(result.current.subActuals['Emergency Fund']).toEqual({ out: 500, in: 500, saved: 500 });
    expect(result.current.actuals.Groceries).toEqual({ out: 174, in: 10, saved: 0 });
  });

  it('keeps money out and in per month for the year and range views', async () => {
    expenseApi.getSummary.mockResolvedValue([
      { type: 'category', category_name: 'Income', period: '2026-09', total_income: 4715, total_expenses: 0, net: 4715 },
      { type: 'subcategory', category_name: 'Coffee', period: '2026-09', total_income: 0, total_expenses: 44, net: -44 },
    ]);
    const { result } = renderHook(() => useBudget());
    let maps;
    await act(async () => { maps = await result.current.fetchYearActuals(2026); });
    expect(maps.catMap.Income['2026-09']).toEqual({ out: 0, in: 4715, saved: 0 });
    expect(maps.subMap.Coffee['2026-09']).toEqual({ out: 44, in: 0, saved: 0 });
  });
});
