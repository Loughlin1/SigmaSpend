import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import TransferMatch from './TransferMatch';
import TransfersBar from './LedgerTable/TransfersBar';
import LedgerTable from './LedgerTable/LedgerTable';
import { showsTransfers } from '../utils/transfers';
import { transfersApi } from '../../../api/client';

vi.mock('../../../api/client', () => ({ transfersApi: { match: vi.fn() }, expenseApi: {}, suggestionsApi: {} }));

const OUT = {
  id: 1, date: '31/01/2026', description: 'Card payment', amount: 800, is_income: false, category_id: 5, splits: [],
  category_metadata: { name: 'Transfers', parent_name: 'Transfers' },
};
const IN = { id: 2, date: '01/02/2026', description: 'Thank you', amount: 800, account_name: 'Credit card', category_name: null };
const OPTION = { ...IN, file_id: 2, category_id: 5 };

beforeEach(() => transfersApi.match.mockReset());

describe('TransferMatch', () => {
  it('names the other side and opens it', async () => {
    transfersApi.match.mockResolvedValue({ status: 'matched', other: IN, options: [] });
    const onOpen = vi.fn();
    render(<TransferMatch expense={OUT} onOpen={onOpen} />);
    fireEvent.click(await screen.findByRole('button', { name: 'Thank you' }));
    expect(onOpen).toHaveBeenCalledWith(2);
    expect(screen.getByText(/neither counts as income or spending/)).toBeInTheDocument();
  });

  it('files a likely other side, then shows them matched', async () => {
    transfersApi.match.mockResolvedValueOnce({ status: 'unmatched', other: null, options: [OPTION] })
      .mockResolvedValue({ status: 'matched', other: IN, options: [] });
    const onFile = vi.fn().mockResolvedValue();
    render(<TransferMatch expense={OUT} onFile={onFile} />);
    expect(await screen.findByText(/so it counts\s+as spending/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Match with Thank you' }));
    await waitFor(() => expect(onFile).toHaveBeenCalledWith(2, 5));
    expect(await screen.findByText(/Transfer between your accounts/)).toBeInTheDocument();
  });

  it('says when filing failed', async () => {
    transfersApi.match.mockResolvedValue({ status: 'unmatched', other: null, options: [OPTION] });
    render(<TransferMatch expense={OUT} onFile={vi.fn().mockRejectedValue(new Error('down'))} />);
    fireEvent.click(await screen.findByRole('button', { name: 'Match with Thank you' }));
    expect(await screen.findByRole('alert')).toBeInTheDocument();
  });

  it('does not ask about other categories', () => {
    render(<TransferMatch expense={{ ...OUT, category_metadata: { name: 'Groceries', parent_name: 'Groceries' } }} />);
    expect(transfersApi.match).not.toHaveBeenCalled();
  });
});

describe('TransfersBar', () => {
  it('speaks up only for likely matches, or when looking at transfers', () => {
    const { container, rerender } = render(<TransfersBar summary={{ unmatched: 12, likely: 0 }} />);
    expect(container).toBeEmptyDOMElement();
    rerender(<TransfersBar summary={{ unmatched: 12, likely: 0 }} viewingTransfers />);
    expect(screen.getByText('12 transfers are missing the other side')).toBeInTheDocument();
    rerender(<TransfersBar summary={{ unmatched: 12, likely: 2 }} />);
    expect(screen.getByText(/2 may match an uncategorised transaction/)).toBeInTheDocument();
    rerender(<TransfersBar summary={{ unmatched: 0, likely: 0 }} showingOnly />);
    expect(screen.getByText(/Every transfer has its other side/)).toBeInTheDocument();
  });

  it('knows when the category filter includes transfers', () => {
    expect(showsTransfers('Groceries,Transfers::direct')).toBe(true);
    expect(showsTransfers('Groceries')).toBe(false);
    expect(showsTransfers(undefined)).toBe(false);
  });
});

it('says how much the totals leave out', () => {
  render(<LedgerTable expenses={[OUT]} accountNameMap={{}} categories={[]} totalCount={1} page={1} limit={25}
    totals={{ income: 0, expenses: 0, transfers: 2, transfersAmount: 1600 }} />);
  expect(screen.getByText(/leaving out 2 transfers between your accounts \(£1,600.00\)/)).toBeInTheDocument();
});
