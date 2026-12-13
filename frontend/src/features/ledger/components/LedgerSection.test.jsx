import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import LedgerSection from './LedgerSection';
import { expenseApi } from '../../../api/client';

vi.mock('../../../api/client', () => ({
  expenseApi: {
    getAll: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
    delete: vi.fn(),
  },
}));

const HOLIDAYS = [
  { id: 1, name: 'Paris', destination: 'France', flag: '🇫🇷', expense_count: 2, total_spend: 300 },
];

const EMPTY_ENVELOPE = { items: [], total_count: 0 };

function renderLedger(url = '/transactions') {
  const props = {
    accountNameMap: {},
    categories: [],
    holidays: HOLIDAYS,
    triggerGlobalRefresh: vi.fn(),
    createRuleFromTransaction: vi.fn(),
  };
  return render(
    <MemoryRouter initialEntries={[url]}>
      <LedgerSection {...props} />
    </MemoryRouter>,
  );
}

const lastFetch = () => expenseApi.getAll.mock.calls.at(-1)[0];

describe('LedgerSection', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    expenseApi.getAll.mockResolvedValue(EMPTY_ENVELOPE);
  });

  it('fetches expenses without a holiday filter by default', async () => {
    renderLedger();
    await waitFor(() => expect(expenseApi.getAll).toHaveBeenCalled());
    expect(lastFetch().holiday_id).toBeUndefined();
    expect(lastFetch().skip).toBe(0);
  });

  it('applies filters from the URL (e.g. a drill-down link)', async () => {
    renderLedger('/transactions?holiday_id=1&category=Food');
    await waitFor(() => expect(expenseApi.getAll).toHaveBeenCalled());
    expect(lastFetch()).toMatchObject({ holiday_id: '1', category: 'Food' });
    expect(screen.getByText('Holiday: 🇫🇷 Paris')).toBeInTheDocument();
  });

  it('fetches the page given in the URL', async () => {
    expenseApi.getAll.mockResolvedValue({ items: [], total_count: 100 });
    renderLedger('/transactions?page=3');
    await waitFor(() => expect(expenseApi.getAll).toHaveBeenCalled());
    expect(expenseApi.getAll.mock.calls[0][0]).toMatchObject({ page: 3, skip: 50 });
  });

  it('moves a page number past the end back to the last page', async () => {
    expenseApi.getAll.mockResolvedValue({ items: [], total_count: 30 }); // 2 pages of 25
    renderLedger('/transactions?page=9');
    await waitFor(() => expect(lastFetch()).toMatchObject({ page: 2 }));
  });

  it('collapses and expands the section from its header', async () => {
    renderLedger();
    await waitFor(() => expect(expenseApi.getAll).toHaveBeenCalled());
    fireEvent.click(screen.getByText('Transaction Ledger'));
    expect(screen.queryByTitle('Refresh transactions')).not.toBeInTheDocument();
    fireEvent.click(screen.getByText('Transaction Ledger'));
    expect(screen.getByTitle('Refresh transactions')).toBeInTheDocument();
  });
});
