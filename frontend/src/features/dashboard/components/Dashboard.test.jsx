import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, fireEvent, within } from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router';
import Dashboard from './Dashboard';
import { expenseApi, budgetApi } from '../../../api/client';

vi.mock('../../../api/client', () => ({
  expenseApi: { getSummary: vi.fn(), getAll: vi.fn() },
  budgetApi: { getAll: vi.fn() },
}));

const TODAY = new Date(2026, 11, 13); // 13 Dec 2026

const row = (period, type, name, income, expenses) => ({
  period, type, category_name: name, parent_name: null,
  total_income: income, total_expenses: expenses, net: income - expenses,
});

const SUMMARY = [
  row('2026-11', 'total', null, 3000, 1200),
  row('2026-11', 'category', 'Food', 0, 500),
  row('2026-11', 'category', 'Bills', 0, 400),
  row('2026-11', 'category', 'Salary', 3000, 0),
  row('2026-11', 'category', 'Uncategorized', 0, 300),
  row('2026-10', 'total', null, 3000, 1000),
  row('2026-12', 'total', null, 0, 240),
  row('2026-12', 'category', 'Food', 0, 240),
];

const CATEGORIES = [
  { id: 1, name: 'Food', icon: '🍔', subcategories: [] },
  { id: 2, name: 'Bills', icon: '🧾', subcategories: [] },
];

const RECENT = [
  { id: 9, date: '10/12/2026', description: 'Tesco Weekly Shop', amount: 92, is_income: false, category_id: 1, account_id: 1 },
  { id: 8, date: '2026-12-01', description: 'Salary', amount: 3000, is_income: true, category_id: null, account_id: 1 },
];

function renderDashboard(url = '/', props = {}) {
  const router = createMemoryRouter(
    [
      { path: '/', element: <Dashboard categories={CATEGORIES} accountNameMap={{ 1: 'Current Account' }} today={TODAY} {...props} /> },
      { path: '/transactions', element: <div>Transactions page</div> },
      { path: '/budget', element: <div>Budget page</div> },
    ],
    { initialEntries: [url] },
  );
  render(<RouterProvider router={router} />);
  return router;
}

const loaded = () => screen.findByText('Spent', { selector: '.stat-tile__label' });
const tile = (label) => screen.getByText(label, { selector: '.stat-tile__label' }).closest('a');

describe('Dashboard', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    expenseApi.getSummary.mockResolvedValue(SUMMARY);
    expenseApi.getAll.mockImplementation(async (params) => (
      params.category === 'Uncategorized' ? { items: [], total_count: 7 } : { items: RECENT, total_count: 2 }
    ));
    budgetApi.getAll.mockResolvedValue([{ category_id: 1, amount: 200, period: 'monthly' }]);
  });

  it('asks for 13 months of summaries ending this month', async () => {
    renderDashboard();
    await loaded();
    expect(expenseApi.getSummary).toHaveBeenCalledWith({ group_by: 'month', start_date: '2025-12-01', end_date: '2026-12-31' });
  });

  it('shows the current month\'s headline figures with links to the transactions behind them', async () => {
    renderDashboard();
    await loaded();
    expect(screen.getByRole('heading', { name: 'December 2026' })).toBeInTheDocument();
    expect(tile('Spent')).toHaveTextContent('£240');
    expect(tile('Spent')).toHaveTextContent('80% less than November');
    expect(tile('Spent')).toHaveAttribute('href', '/transactions?start_date=2026-12-01&end_date=2026-12-31&is_income=false');
    expect(tile('Income')).toHaveTextContent('£0');
    expect(tile('Uncategorised')).toHaveTextContent('7');
    expect(tile('Uncategorised')).toHaveAttribute('href', '/transactions?category=Uncategorized');
  });

  it('opens on a month from the URL and steps between months', async () => {
    const router = renderDashboard('/?month=2026-11');
    await loaded();
    expect(screen.getByRole('heading', { name: 'November 2026' })).toBeInTheDocument();
    expect(tile('Spent')).toHaveTextContent('£1,200');
    expect(tile('Spent')).toHaveTextContent('20% more than October');
    expect(tile('Net')).toHaveTextContent('+£1,800');

    fireEvent.click(screen.getByRole('button', { name: 'Previous month' }));
    expect(router.state.location.search).toBe('?month=2026-10');
    fireEvent.click(screen.getByRole('button', { name: 'This month' }));
    expect(router.state.location.search).toBe('?month=2026-12');
    expect(screen.getByRole('button', { name: 'Next month' })).toBeDisabled();
  });

  it('ignores a future or malformed month in the URL', async () => {
    renderDashboard('/?month=2027-04');
    await loaded();
    expect(screen.getByRole('heading', { name: 'December 2026' })).toBeInTheDocument();
  });

  it('falls back to the latest month with data when this month is empty', async () => {
    expenseApi.getSummary.mockResolvedValue(SUMMARY.filter(r => r.period !== '2026-12'));
    renderDashboard();
    await loaded();
    expect(screen.getByRole('heading', { name: 'November 2026' })).toBeInTheDocument();
    expect(screen.getByText(/Nothing recorded for December yet/)).toBeInTheDocument();
  });

  it('ranks where the money went, each linking to that category\'s transactions', async () => {
    renderDashboard('/?month=2026-11');
    await loaded();
    const card = screen.getByRole('region', { name: 'Where it went' });
    const links = within(card).getAllByRole('link').filter(a => a.classList.contains('top-cats__row'));
    expect(links.map(a => a.querySelector('.top-cats__name').textContent.trim()))
      .toEqual(['🍔 Food', '🧾 Bills', '❓ Uncategorized']);
    expect(links[0]).toHaveTextContent('£500');
    expect(links[0]).toHaveTextContent('42%');
    expect(links[0]).toHaveAttribute('href', '/transactions?category=Food&start_date=2026-11-01&end_date=2026-11-30&is_income=false');
  });

  it('shows budgets with their state in words', async () => {
    renderDashboard('/?month=2026-11');
    await loaded();
    const card = screen.getByRole('region', { name: 'Budgets' });
    expect(within(card).getByText('£500 of £200')).toBeInTheDocument();
    expect(within(card).getByText(/£300 over/)).toBeInTheDocument();
    expect(within(card).getByRole('progressbar', { name: 'Food budget used' })).toHaveAttribute('aria-valuenow', '250');
  });

  it('shows money moved into savings as saved, not spent', async () => {
    const isa = { ...row('2026-12', 'category', 'ISA', 0, 300), bucket: '20_savings', total_saved: 300 };
    expenseApi.getSummary.mockResolvedValue([...SUMMARY, isa]);
    budgetApi.getAll.mockResolvedValue([{ category_id: 3, amount: 250, period: 'monthly' }]);
    renderDashboard('/', { categories: [...CATEGORIES, { id: 3, name: 'ISA', bucket: '20_savings', subcategories: [] }] });
    await loaded();
    expect(tile('Spent')).toHaveTextContent('£240');
    expect(tile('Saved')).toHaveTextContent('£300');
    expect(tile('Saved')).toHaveAttribute('href', '/budget?month=2026-12');
    const card = screen.getByRole('region', { name: 'Budgets' });
    expect(within(card).getByText(/Target reached/)).toBeInTheDocument();
    expect(within(card).queryByText(/over/)).not.toBeInTheDocument();
  });

  it('shows a month when more was taken out of savings than put in', async () => {
    const pot = { ...row('2026-12', 'category', 'Pot', 200, 200), bucket: '20_savings', total_saved: -200 };
    expenseApi.getSummary.mockResolvedValue([...SUMMARY, pot]);
    renderDashboard();
    await loaded();
    expect(tile('Saved')).toHaveTextContent('−£200');
    expect(tile('Saved')).toHaveTextContent('More taken out than put in');
    expect(tile('Income')).toHaveTextContent('£0');
  });

  it('invites setting budgets when there are none', async () => {
    budgetApi.getAll.mockResolvedValue([]);
    renderDashboard();
    await loaded();
    expect(screen.getByRole('link', { name: 'Set some on the Budget page' })).toHaveAttribute('href', '/budget');
  });

  it('lists the latest transactions', async () => {
    renderDashboard();
    await loaded();
    const card = screen.getByRole('region', { name: 'Latest transactions' });
    expect(within(card).getByText('Tesco Weekly Shop')).toBeInTheDocument();
    expect(within(card).getByText('🍔 Food · Current Account')).toBeInTheDocument();
    expect(within(card).getByText('+£3,000.00')).toBeInTheDocument();
    expect(within(card).getByText('10 Dec')).toBeInTheDocument(); // API dates are DD/MM/YYYY
    expect(within(card).getByText('1 Dec')).toBeInTheDocument();  // ISO also accepted
  });

  it('selects a month from the table view', async () => {
    const router = renderDashboard();
    await loaded();
    fireEvent.click(screen.getByRole('button', { name: 'Oct 2026' }));
    expect(router.state.location.search).toBe('?month=2026-10');
  });

  it('keeps working when one request fails', async () => {
    expenseApi.getAll.mockRejectedValue(new Error('boom'));
    renderDashboard();
    await loaded();
    expect(tile('Uncategorised')).toHaveTextContent('Couldn’t check');
    expect(screen.getByText('Couldn’t load recent transactions.')).toBeInTheDocument();
    expect(tile('Spent')).toHaveTextContent('£240');
  });

  it('says so when the figures can\'t be loaded', async () => {
    expenseApi.getSummary.mockRejectedValue(new Error('down'));
    renderDashboard();
    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('Couldn’t load your figures'));
  });

  it('reloads when refreshKey changes (after an import)', async () => {
    const router = createMemoryRouter([{ path: '/', element: <Dashboard categories={CATEGORIES} today={TODAY} refreshKey={0} /> }]);
    const { rerender } = render(<RouterProvider router={router} />);
    await loaded();
    expect(expenseApi.getSummary).toHaveBeenCalledTimes(1);
    const router2 = createMemoryRouter([{ path: '/', element: <Dashboard categories={CATEGORIES} today={TODAY} refreshKey={1} /> }]);
    rerender(<RouterProvider router={router2} />);
    await waitFor(() => expect(expenseApi.getSummary).toHaveBeenCalledTimes(2));
  });

  it('exports the month on screen', async () => {
    renderDashboard('/?month=2026-11');
    await loaded();
    fireEvent.click(screen.getByRole('button', { name: 'Export summary' }));
    const dialog = screen.getByRole('dialog', { name: 'Export summary' });
    expect(within(dialog).getByLabelText('Period')).toHaveDisplayValue('November 2026');
  });
});
