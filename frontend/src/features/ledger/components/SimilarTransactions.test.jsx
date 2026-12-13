import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import SimilarTransactions from './SimilarTransactions';
import { lastTwelveMonths } from '../hooks/useSimilarTransactions';
import { expenseApi } from '../../../api/client';

vi.mock('../../../api/client', () => ({ expenseApi: { getAll: vi.fn() } }));

const EXPENSE = { id: 1, date: '05/09/2026', description: 'Tesco Weekly Shop', amount: 92, is_income: false };
const RECENT = {
  items: [
    EXPENSE,
    { id: 2, date: '05/08/2026', description: 'Tesco Weekly Shop', amount: 98, is_income: false },
    { id: 3, date: '15/07/2026', description: 'Tesco & Lidl Shops', amount: 90, is_income: false },
  ],
  total_count: 14,
};
const YEAR = { items: [], total_count: 9, total_expenses: 837.5, total_income: 0 };

function mockApi() {
  expenseApi.getAll.mockImplementation((params) => Promise.resolve(params.start_date ? YEAR : RECENT));
}

describe('SimilarTransactions', () => {
  beforeEach(() => { vi.clearAllMocks(); mockApi(); });

  it('searches for the merchant over the last 12 months', async () => {
    render(<SimilarTransactions expense={EXPENSE} todayIso="2026-12-13" />);
    await screen.findByText('More like “tesco”');
    await waitFor(() => expect(expenseApi.getAll).toHaveBeenCalledTimes(2));
    expect(expenseApi.getAll).toHaveBeenCalledWith(expect.objectContaining({ q: 'tesco', sort_date: 'desc' }));
    expect(expenseApi.getAll).toHaveBeenCalledWith(expect.objectContaining({
      q: 'tesco', start_date: '2025-12-14', end_date: '2026-12-13',
    }));
  });

  it('shows the 12-month total, monthly average and the others, not this one', async () => {
    render(<SimilarTransactions expense={EXPENSE} todayIso="2026-12-13" />);
    const spent = await screen.findByText('Spent, last 12 months');
    expect(spent.nextSibling).toHaveTextContent('£837.50');
    expect(screen.getByText('Monthly average').nextSibling).toHaveTextContent('£69.79');
    expect(screen.getByText('Transactions').nextSibling).toHaveTextContent('9');

    const items = screen.getAllByRole('listitem');
    expect(items).toHaveLength(2);
    expect(items[0]).toHaveTextContent('Wed 5 Aug');
    expect(items[1]).toHaveTextContent('Tesco & Lidl Shops');
  });

  it('opens a similar transaction and links to all of them', async () => {
    const onOpen = vi.fn();
    const onSeeAll = vi.fn();
    render(<SimilarTransactions expense={EXPENSE} onOpen={onOpen} onSeeAll={onSeeAll} todayIso="2026-12-13" />);
    fireEvent.click(await screen.findByRole('button', { name: /Tesco & Lidl Shops/ }));
    expect(onOpen).toHaveBeenCalledWith(RECENT.items[2]);

    const link = screen.getByRole('link', { name: 'See all 14 on the Transactions page →' });
    expect(link).toHaveAttribute('href', '/transactions?q=tesco');
    fireEvent.click(link);
    expect(onSeeAll).toHaveBeenCalledWith('tesco');
  });

  it('says so when there are no others', async () => {
    expenseApi.getAll.mockResolvedValue({ items: [EXPENSE], total_count: 1, total_expenses: 92 });
    render(<SimilarTransactions expense={EXPENSE} todayIso="2026-12-13" />);
    expect(await screen.findByText('No others yet.')).toBeInTheDocument();
  });

  it('shows nothing when the description has no usable words', () => {
    const { container } = render(<SimilarTransactions expense={{ ...EXPENSE, description: '0123 29/09' }} />);
    expect(container).toBeEmptyDOMElement();
    expect(expenseApi.getAll).not.toHaveBeenCalled();
  });
});

describe('lastTwelveMonths', () => {
  it('runs from the day after this date last year to today', () => {
    expect(lastTwelveMonths(new Date(2026, 11, 13))).toEqual({ start_date: '2025-12-14', end_date: '2026-12-13' });
    expect(lastTwelveMonths(new Date(2026, 0, 31))).toEqual({ start_date: '2025-02-01', end_date: '2026-01-31' });
  });
});
