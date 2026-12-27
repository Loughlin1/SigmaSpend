import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import Trips from './Trips';
import { holidaysApi } from '../../../api/client';

vi.mock('../../../api/client', () => ({ holidaysApi: { getSummary: vi.fn() } }));

const TODAY = '2026-09-20';
const TRIPS = [
  { id: 1, name: 'Lisbon Trip', destination: 'Lisbon, Portugal', flag: '🇵🇹', start_date: '2026-03-14', end_date: '2026-03-18', expense_count: 3, total_spend: 500, notes: null },
  { id: 2, name: 'Rome', destination: 'Rome, Italy', flag: '🇮🇹', start_date: '2026-10-10', end_date: '2026-10-12', expense_count: 0, total_spend: 0, notes: 'Booked' },
  { id: 3, name: 'Paid back', destination: null, flag: null, start_date: '2026-01-02', end_date: '2026-01-03', expense_count: 1, total_spend: -40, notes: null },
];

function renderTrips(props = {}) {
  const handlers = {
    onCreateHoliday: vi.fn().mockResolvedValue({}),
    onUpdateHoliday: vi.fn().mockResolvedValue({}),
    onDeleteHoliday: vi.fn().mockResolvedValue({}),
    onOpenTransactions: vi.fn(),
    onAddingChange: vi.fn(),
  };
  const utils = render(<Trips holidays={TRIPS} today={TODAY} {...handlers} {...props} />);
  return { ...utils, ...handlers };
}

const card = (name) => screen.getByRole('article', { name });

describe('Trips', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    holidaysApi.getSummary.mockResolvedValue([
      { period: '2026-03-14', type: 'category', category_name: 'Travel', parent_name: null, total_income: 0, total_expenses: 500, net: -500 },
      { period: '2026-03-14', type: 'subcategory', category_name: 'Hotels', parent_name: 'Travel', total_income: 0, total_expenses: 380, net: -380 },
    ]);
  });

  it('splits trips into coming up and past', () => {
    renderTrips();
    const ahead = screen.getByRole('region', { name: 'Coming up' });
    expect(within(ahead).getByRole('heading', { name: 'Rome' })).toBeInTheDocument();
    expect(within(ahead).getByText('In 20 days')).toBeInTheDocument();
    const past = screen.getByRole('region', { name: 'Past trips' });
    expect(within(past).getAllByRole('article').map(a => a.getAttribute('aria-labelledby'))).toEqual(['trip-1', 'trip-3']);
  });

  it('shows headline figures', () => {
    renderTrips();
    expect(screen.getByText('Spent on trips in 2026')).toBeInTheDocument();
    expect(screen.getByText('Next: Rome, in 20 days')).toBeInTheDocument();
  });

  it('shows what a trip cost, per night, and where the money went', async () => {
    renderTrips();
    const lisbon = card('Lisbon Trip');
    expect(within(lisbon).getByText('£500.00')).toBeInTheDocument();
    expect(within(lisbon).getByText('£125.00 a night')).toBeInTheDocument();
    expect(within(lisbon).getByText('Lisbon, Portugal · 14–18 Mar 2026 · 4 nights')).toBeInTheDocument();
    await waitFor(() => expect(within(lisbon).getByText('Hotels')).toBeInTheDocument());
    expect(within(lisbon).getByText('76%')).toBeInTheDocument();
    expect(within(lisbon).getByText('Other')).toBeInTheDocument();
  });

  it('offers an export only for trips with spending', () => {
    renderTrips();
    expect(within(card('Rome')).queryByRole('button', { name: 'Export Rome' })).not.toBeInTheDocument();
    fireEvent.click(within(card('Lisbon Trip')).getByRole('button', { name: 'Export Lisbon Trip' }));
    expect(screen.getByRole('dialog', { name: 'Export Lisbon Trip' })).toBeInTheDocument();
  });

  it('only loads spending for trips with linked transactions', async () => {
    renderTrips();
    await waitFor(() => expect(holidaysApi.getSummary).toHaveBeenCalledTimes(2));
    expect(holidaysApi.getSummary).not.toHaveBeenCalledWith(2);
    expect(within(card('Rome')).getByText(/Nothing linked yet/)).toBeInTheDocument();
  });

  it('says when more was paid back than spent', () => {
    renderTrips();
    expect(within(card('Paid back')).getByText('more paid back than spent')).toBeInTheDocument();
  });

  it('opens a trip’s transactions', () => {
    const { onOpenTransactions } = renderTrips();
    fireEvent.click(within(card('Lisbon Trip')).getByRole('button', { name: 'View 3 transactions →' }));
    expect(onOpenTransactions).toHaveBeenCalledWith({ holiday_id: '1' });
  });

  it('asks before deleting, and says the transactions are kept', async () => {
    const { onDeleteHoliday } = renderTrips();
    fireEvent.click(screen.getByRole('button', { name: 'Delete Lisbon Trip' }));
    expect(screen.getByText(/Its 3 transactions stay in your ledger/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Delete trip' }));
    await waitFor(() => expect(onDeleteHoliday).toHaveBeenCalledWith(1));
  });

  it('edits a trip in a dialog', async () => {
    const { onUpdateHoliday } = renderTrips();
    fireEvent.click(screen.getByRole('button', { name: 'Edit Rome' }));
    const dialog = screen.getByRole('dialog', { name: 'Edit trip' });
    fireEvent.change(within(dialog).getByLabelText('Trip name'), { target: { value: 'Rome weekend' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save changes' }));
    await waitFor(() => expect(onUpdateHoliday).toHaveBeenCalledWith(2, {
      name: 'Rome weekend', destination: 'Rome, Italy', start_date: '2026-10-10', end_date: '2026-10-12', notes: 'Booked', flag: '🇮🇹',
    }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });

  it('shows an empty state that offers to add the first trip', () => {
    const { onAddingChange } = renderTrips({ holidays: [] });
    fireEvent.click(screen.getByRole('button', { name: 'Add your first trip' }));
    expect(onAddingChange).toHaveBeenCalledWith(true);
  });
});
