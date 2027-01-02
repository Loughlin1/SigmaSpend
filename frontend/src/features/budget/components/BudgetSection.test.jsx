import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router';
import BudgetSection from './BudgetSection';
import { expenseApi, budgetApi, bucketBudgetApi, payApi, categoryApi } from '../../../api/client';
import { downloadCsv } from '../../../utils/csv';

vi.mock('../../../api/client', () => ({
  expenseApi: { getSummary: vi.fn() },
  budgetApi: { getAll: vi.fn(), upsert: vi.fn(), delete: vi.fn() },
  bucketBudgetApi: { getAll: vi.fn(), upsert: vi.fn(), delete: vi.fn() },
  payApi: { list: vi.fn() },
  categoryApi: { updateBucket: vi.fn() },
}));

vi.mock('../../../utils/csv', async (original) => ({ ...(await original()), downloadCsv: vi.fn() }));

const TODAY = new Date(2026, 9, 15); // 15 Oct 2026

const CATEGORIES = [
  { id: 1, name: 'Rent', icon: '🏠', bucket: '50_needs', subcategories: [] },
  { id: 2, name: 'Coffee', icon: '☕', bucket: '30_wants', subcategories: [] },
  { id: 3, name: 'Savings', icon: '💰', bucket: '20_savings', subcategories: [] },
  { id: 4, name: 'Gifts', icon: '🎁', bucket: null, subcategories: [] },
  { id: 5, name: 'Hobbies', icon: '🎨', bucket: '30_wants', subcategories: [] },
];

const row = (period, name, expenses) => ({
  period, type: 'category', category_name: name, total_income: 0, total_expenses: expenses, net: -expenses,
});

function renderAt(path, props = {}) {
  const onDrillDown = vi.fn();
  const router = createMemoryRouter(
    [{ path: '/budget', element: <BudgetSection categories={CATEGORIES} onDrillDown={onDrillDown} today={TODAY} {...props} /> }],
    { initialEntries: [path] },
  );
  render(<RouterProvider router={router} />);
  return { router, onDrillDown };
}

describe('BudgetSection', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    budgetApi.getAll.mockResolvedValue([{ category_id: 2, amount: 40, period: 'monthly' }]);
    bucketBudgetApi.getAll.mockResolvedValue([]);
    // A pay rise in October: September keeps the £1,000 it had then.
    payApi.list.mockResolvedValue([
      { month: '2026-01', monthly_net_income: 1000 },
      { month: '2026-10', monthly_net_income: 2000 },
    ]);
    budgetApi.upsert.mockResolvedValue({});
    expenseApi.getSummary.mockImplementation(({ start_date }) => Promise.resolve(
      start_date === '2026-09-01'
        ? [row('2026-09', 'Rent', 500), row('2026-09', 'Coffee', 50), row('2026-09', 'Gifts', 30)]
        : [],
    ));
  });

  it('opens on last month, and steps through months in the URL', async () => {
    const { router } = renderAt('/budget');
    expect(screen.getByRole('heading', { name: 'September 2026' })).toBeInTheDocument();
    await screen.findByText(/spent in September/);

    fireEvent.click(screen.getByRole('button', { name: 'Next month' }));
    expect(router.state.location.search).toBe('?month=2026-10');
    expect(screen.getByRole('heading', { name: 'October 2026' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Next month' })).toBeDisabled();
  });

  it('shows the plan against take-home pay, with status in words', async () => {
    renderAt('/budget?month=2026-09');
    const plan = await screen.findByRole('region', { name: 'Your 60/30/10 plan' });
    await waitFor(() => expect(within(plan).getByText('£550')).toBeInTheDocument());
    expect(within(plan).getByText(/£450 not spent/)).toBeInTheDocument();
    // Needs: £500 of a £600 target (83%, so still "ok"); Wants: £50 of £300; Savings: £0 of £100.
    const needs = within(plan).getByRole('heading', { name: 'Needs' }).closest('li');
    expect(within(needs).getByText(/£100 left/)).toHaveClass('budget-status--ok');
    expect(within(plan).getByText(/£250 left/)).toBeInTheDocument();
    expect(within(plan).getByText(/£30 went to categories that aren’t in a bucket/)).toBeInTheDocument();
  });

  it('shows the pay from the month being viewed, read-only, with a link to change it', async () => {
    renderAt('/budget?month=2026-09');
    const plan = await screen.findByRole('region', { name: 'Your 60/30/10 plan' });
    await waitFor(() => expect(within(plan).getByText(/Your pay since January 2026/)).toBeInTheDocument());
    expect(within(plan).queryByRole('textbox', { name: 'Monthly take-home pay' })).not.toBeInTheDocument();
    expect(within(plan).getByRole('link', { name: 'Change it on the Pay page' })).toHaveAttribute('href', '/pay');
  });

  it('shows the later pay after a pay change', async () => {
    renderAt('/budget?month=2026-10');
    const plan = await screen.findByRole('region', { name: 'Your 60/30/10 plan' });
    await waitFor(() => expect(within(plan).getByText(/of £2,000 take-home/)).toBeInTheDocument());
    expect(within(plan).getByText(/Your pay since October 2026/)).toBeInTheDocument();
  });

  it('flags a category that went over its budget', async () => {
    renderAt('/budget?month=2026-09');
    await screen.findByText(/spent in September/);
    await waitFor(() => expect(screen.getByText(/£10 over/)).toBeInTheDocument()); // Coffee: £50 of £40
  });

  it('hides categories with nothing spent and no budget until asked', async () => {
    renderAt('/budget?month=2026-09');
    await screen.findByText(/spent in September/);
    expect(screen.queryByText('Hobbies')).not.toBeInTheDocument();
    fireEvent.click(screen.getByLabelText('Show categories with nothing spent'));
    expect(screen.getByText('Hobbies')).toBeInTheDocument();
  });

  it('saves a category budget when you leave the field, not on every keystroke', async () => {
    renderAt('/budget?month=2026-09');
    const input = await screen.findByLabelText('Monthly budget for Rent');
    fireEvent.change(input, { target: { value: '55' } });
    fireEvent.change(input, { target: { value: '550' } });
    expect(budgetApi.upsert).not.toHaveBeenCalled();
    fireEvent.blur(input);
    await waitFor(() => expect(budgetApi.upsert).toHaveBeenCalledWith(1, { amount: 550, period: 'monthly' }));
    expect(budgetApi.upsert).toHaveBeenCalledTimes(1);
  });

  it('puts the saved value back on Escape', async () => {
    renderAt('/budget?month=2026-09');
    const input = await screen.findByLabelText('Monthly budget for Coffee');
    await waitFor(() => expect(input).toHaveValue('40'));
    fireEvent.change(input, { target: { value: '99' } });
    fireEvent.keyDown(input, { key: 'Escape' });
    expect(input).toHaveValue('40');
    fireEvent.blur(input);
    expect(budgetApi.upsert).not.toHaveBeenCalled();
  });

  it('opens the transactions behind a spent amount', async () => {
    const { onDrillDown } = renderAt('/budget?month=2026-09');
    fireEvent.click(await screen.findByRole('button', { name: '£500.00' }));
    expect(onDrillDown).toHaveBeenCalledWith({ category: 'Rent', start_date: '2026-09-01', end_date: '2026-09-30' });
  });

  it('shows a month-by-month table for a year', async () => {
    expenseApi.getSummary.mockImplementation(({ start_date }) => Promise.resolve(
      start_date === '2026-01-01'
        ? [row('2026-02', 'Coffee', 45), row('2026-03', 'Coffee', 20)]
        : [],
    ));
    const { router } = renderAt('/budget');
    fireEvent.click(screen.getByRole('button', { name: 'Year' }));
    expect(router.state.location.search).toBe('?view=year');
    const table = await screen.findByRole('table');
    expect(within(table).getByRole('columnheader', { name: 'Feb' })).toBeInTheDocument();
    // Coffee's £45 in February is over its £40 budget.
    expect(within(table).getByRole('button', { name: '£45' }).closest('td')).toHaveClass('is-over');
    expect(within(table).getAllByText('£65').length).toBeGreaterThan(0);
  });

  it('shows and edits a budget for a whole category with subcategories', async () => {
    const categories = [
      ...CATEGORIES,
      { id: 6, name: 'Eating Out', icon: '🍽️', bucket: '30_wants', subcategories: [
        { id: 61, name: 'Takeaway', parent_id: 6, bucket: '30_wants' },
        { id: 62, name: 'Restaurants', parent_id: 6, bucket: '30_wants' },
      ] },
    ];
    budgetApi.getAll.mockResolvedValue([{ category_id: 6, amount: 100, period: 'monthly' }]);
    expenseApi.getSummary.mockResolvedValue([
      row('2026-09', 'Eating Out', 130),
      { ...row('2026-09', 'Takeaway', 90), type: 'subcategory', parent_name: 'Eating Out' },
      { ...row('2026-09', 'Restaurants', 40), type: 'subcategory', parent_name: 'Eating Out' },
    ]);
    renderAt('/budget?month=2026-09', { categories });

    const section = (await screen.findByText('Whole-category budgets')).closest('section');
    const input = within(section).getByLabelText('Monthly budget for All of Eating Out');
    await waitFor(() => expect(input).toHaveValue('100'));
    expect(within(section).getByText('£130.00')).toBeInTheDocument();
    expect(within(section).getByText(/£30 over/)).toBeInTheDocument();

    fireEvent.change(input, { target: { value: '150' } });
    fireEvent.blur(input);
    await waitFor(() => expect(budgetApi.upsert).toHaveBeenCalledWith(6, { amount: 150, period: 'monthly' }));
  });

  it('changes a category’s bucket', async () => {
    categoryApi.updateBucket.mockResolvedValue({});
    const onCategoryUpdated = vi.fn();
    renderAt('/budget?month=2026-09', { onCategoryUpdated });
    fireEvent.change(await screen.findByLabelText('Bucket for Gifts'), { target: { value: '30_wants' } });
    await waitFor(() => expect(categoryApi.updateBucket).toHaveBeenCalledWith(4, '30_wants'));
    expect(onCategoryUpdated).toHaveBeenCalled();
  });

  it('exports the period on screen as a CSV', async () => {
    const { router } = renderAt('/budget?month=2026-09');
    await waitFor(() => expect(screen.getByText(/£10 over/)).toBeInTheDocument());
    fireEvent.click(screen.getByRole('button', { name: 'Export CSV' }));
    await waitFor(() => expect(downloadCsv).toHaveBeenCalledTimes(1));
    const [name, , rows] = downloadCsv.mock.calls[0];
    expect(name).toBe('sigmaspend-budget-2026-09');
    expect(rows).toContainEqual(['Category', 'Wants', 'Coffee', null, 40, 50, -10]);

    await router.navigate('/budget?view=range&from=2026-06&to=2026-03');
    await waitFor(() => expect(screen.queryByText(/£10 over/)).not.toBeInTheDocument()); // the range is showing
    fireEvent.click(await screen.findByRole('button', { name: 'Export CSV' }));
    await waitFor(() => expect(downloadCsv).toHaveBeenCalledTimes(2));
    expect(downloadCsv.mock.calls[1][0]).toBe('sigmaspend-budget-2026-03-to-2026-06');
    expect(expenseApi.getSummary).toHaveBeenLastCalledWith({ group_by: 'month', start_date: '2026-03-01', end_date: '2026-06-30' });
  });

  it('says when the export fails', async () => {
    renderAt('/budget?month=2026-09');
    await waitFor(() => expect(screen.getByText(/£10 over/)).toBeInTheDocument());
    expenseApi.getSummary.mockRejectedValueOnce(new Error('down'));
    fireEvent.click(screen.getByRole('button', { name: 'Export CSV' }));
    expect(await screen.findByText(/Couldn’t export the budget/)).toBeInTheDocument();
    expect(downloadCsv).not.toHaveBeenCalled();
  });
});
