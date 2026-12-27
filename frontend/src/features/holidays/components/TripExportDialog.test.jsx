import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import TripExportDialog from './TripExportDialog';
import { expenseApi, holidaysApi } from '../../../api/client';
import { downloadCsv } from '../../../utils/csv';

vi.mock('../../../api/client', () => ({ expenseApi: { getAll: vi.fn() }, holidaysApi: { getSummary: vi.fn() } }));
vi.mock('../../../utils/csv', async (original) => ({ ...(await original()), downloadCsv: vi.fn() }));

const TRIP = {
  id: 1, name: 'Lisbon Trip', destination: 'Lisbon, Portugal', start_date: '2026-03-14', end_date: '2026-03-18',
  total_spend: 380, notes: 'Booking ref ABC123',
};

function open() {
  const onClose = vi.fn();
  render(<TripExportDialog holiday={TRIP} onClose={onClose} />);
  return onClose;
}
const report = () => document.querySelector('.print-report');

describe('TripExportDialog', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.print = vi.fn();
    holidaysApi.getSummary.mockResolvedValue([
      { type: 'category', category_name: 'Travel', parent_name: null, net: -380 },
      { type: 'subcategory', category_name: 'Hotels', parent_name: 'Travel', net: -380 },
    ]);
    expenseApi.getAll.mockResolvedValue({
      total_count: 1,
      items: [{
        id: 9, date: '14/03/2026', description: 'Hotel Lisboa', amount: 380, is_income: false, splits: [],
        notes: 'private', category_metadata: { full_path: 'Travel > Hotels' },
      }],
    });
  });

  it('leaves out notes and transactions unless they’re ticked', async () => {
    open();
    fireEvent.click(screen.getByRole('button', { name: 'Create PDF' }));
    await waitFor(() => expect(window.print).toHaveBeenCalledTimes(1));
    expect(report()).toHaveTextContent('Lisbon, Portugal · 14–18 Mar 2026');
    expect(report()).toHaveTextContent('Cost per night£95.00');
    expect(report()).toHaveTextContent('Travel › Hotels£380.00100.0%');
    expect(report()).not.toHaveTextContent('ABC123');
    expect(report()).not.toHaveTextContent('Hotel Lisboa');
    expect(expenseApi.getAll).not.toHaveBeenCalled();
  });

  it('includes them when ticked, but never a transaction’s own notes', async () => {
    open();
    fireEvent.click(screen.getByLabelText(/list of the transactions/));
    fireEvent.click(screen.getByLabelText(/your notes about the trip/));
    fireEvent.click(screen.getByRole('button', { name: 'Create PDF' }));
    await waitFor(() => expect(window.print).toHaveBeenCalled());
    expect(report()).toHaveTextContent('ABC123');
    expect(report()).toHaveTextContent('Hotel Lisboa');
    expect(report()).not.toHaveTextContent('private');
  });

  it('downloads category totals as a CSV', async () => {
    const onClose = open();
    fireEvent.click(screen.getByLabelText(/CSV/));
    fireEvent.click(screen.getByRole('button', { name: 'Download CSV' }));
    await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
    expect(downloadCsv).toHaveBeenLastCalledWith('sigmaspend-trip-lisbon-trip', ['Category', 'Subcategory', 'Cost'],
      [['Travel', 'Hotels', 380], ['Total', null, 380]]);
  });

  it('downloads the transactions as a CSV instead when ticked', async () => {
    const onClose = open();
    fireEvent.click(screen.getByLabelText(/CSV/));
    fireEvent.click(screen.getByLabelText(/List each transaction/));
    fireEvent.click(screen.getByRole('button', { name: 'Download CSV' }));
    await waitFor(() => expect(onClose).toHaveBeenCalled());
    expect(downloadCsv).toHaveBeenCalledWith('sigmaspend-trip-lisbon-trip', ['Date', 'Description', 'Category', 'Subcategory', 'Cost'],
      [['14/03/2026', 'Hotel Lisboa', 'Travel', 'Hotels', 380]]);
  });

  it('says when the spending can’t load', async () => {
    const onClose = open();
    holidaysApi.getSummary.mockRejectedValueOnce(new Error('down'));
    fireEvent.click(screen.getByRole('button', { name: 'Create PDF' }));
    expect(await screen.findByText(/Couldn’t load this trip’s spending/)).toBeInTheDocument();
    expect(onClose).not.toHaveBeenCalled();
  });
});
