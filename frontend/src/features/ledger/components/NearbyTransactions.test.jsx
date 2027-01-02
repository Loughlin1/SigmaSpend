import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import NearbyTransactions from './NearbyTransactions';
import { expenseApi } from '../../../api/client';

vi.mock('../../../api/client', () => ({ expenseApi: { getAll: vi.fn() } }));

const tx = (id, date, description, amount, extra = {}) => ({
  id, date, description, amount, is_income: false, account_id: 1, splits: [], paid_back_by: [],
  category_metadata: { full_path: 'Eating Out > Restaurants' }, ...extra,
});
const SAM = tx(1, '01/10/2026', 'Sam', 30.1, { is_income: true, category_metadata: { full_path: 'Uncategorized' } });
const ITEMS = [
  tx(2, '02/10/2026', 'Pizza', 60.2, { account_id: 2 }),
  SAM,
  tx(3, '01/10/2026', 'Taxi', 30.1),
  tx(4, '30/09/2026', 'Museum', 45),
  tx(5, '30/09/2026', 'Settled lunch', 30.1, { paid_back_by: [{ amount: 30.1, expense: { id: 9 } }] }),
];
const ACCOUNTS = { 1: 'Current', 2: 'Credit card' };

beforeEach(() => { expenseApi.getAll.mockReset().mockResolvedValue({ items: ITEMS }); });

describe('NearbyTransactions', () => {
  it('shows the days either side, with this transaction in its place', async () => {
    const onOpen = vi.fn();
    render(<NearbyTransactions expense={SAM} accountNameMap={ACCOUNTS} onOpen={onOpen} />);
    fireEvent.click(await screen.findByRole('button', { name: /Pizza/ }));
    expect(onOpen).toHaveBeenCalledWith(ITEMS[0]);
    expect(screen.getByText(/Eating Out › Restaurants · Credit card/)).toBeInTheDocument();
    expect(expenseApi.getAll).toHaveBeenCalledWith(expect.objectContaining({ start_date: '2026-09-28', end_date: '2026-10-04' }));
    expect(screen.getByText('Sam').closest('li')).toHaveAttribute('aria-current', 'true');
    expect(screen.queryByRole('button', { name: /^Sam\b/ })).not.toBeInTheDocument();
  });

  it('marks spending of the same amount or twice it, unless already paid back', async () => {
    render(<NearbyTransactions expense={SAM} onOpen={vi.fn()} />);
    expect(await screen.findByRole('button', { name: /Taxi.*Same amount/ })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Pizza.*Twice the amount/ })).toBeInTheDocument();
    expect(screen.getAllByText(/Same amount|Twice the amount/)).toHaveLength(2);
  });

  it('marks nothing for spending', async () => {
    render(<NearbyTransactions expense={ITEMS[2]} onOpen={vi.fn()} />);
    await screen.findByText('Pizza');
    expect(screen.queryByText(/Same amount|Twice the amount/)).not.toBeInTheDocument();
  });

  it('widens to more days', async () => {
    render(<NearbyTransactions expense={SAM} />);
    await screen.findByText('Pizza');
    expect(screen.queryByRole('button', { name: /Pizza/ })).not.toBeInTheDocument(); // read-only while editing
    fireEvent.click(screen.getByRole('button', { name: 'Show 7 days either side' }));
    expect(screen.getByText('Pizza')).toBeInTheDocument();
    await waitFor(() => expect(expenseApi.getAll).toHaveBeenLastCalledWith(
      expect.objectContaining({ start_date: '2026-09-24', end_date: '2026-10-08' })));
    expect(await screen.findByRole('button', { name: 'Show 14 days either side' })).toBeEnabled();
  });

  it('says when there is nothing else, or it failed', async () => {
    expenseApi.getAll.mockResolvedValueOnce({ items: [SAM] });
    const { unmount } = render(<NearbyTransactions expense={SAM} />);
    expect(await screen.findByText('Nothing else within 3 days.')).toBeInTheDocument();
    unmount();
    expenseApi.getAll.mockRejectedValueOnce(new Error('down'));
    render(<NearbyTransactions expense={SAM} />);
    expect(await screen.findByRole('alert')).toHaveTextContent('Couldn’t load');
  });
});
