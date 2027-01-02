import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import TransferCheck from './TransferCheck';
import { transfersApi } from '../../../api/client';

vi.mock('../../../api/client', () => ({ transfersApi: { check: vi.fn() } }));

const side = (id, description, more = {}) => ({
  id, description, date: '31/01/2026', amount: 800, account_name: 'Current', category_name: 'Transfers', ...more,
});
const OUT = side(1, 'Card payment');
const IN = side(2, 'Thank you', { account_name: 'Card', category_name: null });
const pair = (reason, more = {}) => ({
  reason, money_out: OUT, money_in: IN, file_ids: [], category_id: 5, days: 1, difference: 0, ...more,
});
const NOTHING = { transfers: 2, matched: 1, category_id: 5, suggestions: [], unfiled: [], missing: [], uncertain: [] };

function show(found, props = {}) {
  transfersApi.check.mockResolvedValue({ ...NOTHING, ...found });
  const handlers = { onOpen: vi.fn(), onFile: vi.fn().mockResolvedValue(), onLink: vi.fn().mockResolvedValue(), onClose: vi.fn(), ...props };
  render(<TransferCheck {...handlers} />);
  return handlers;
}

describe('TransferCheck', () => {
  beforeEach(() => { transfersApi.check.mockReset(); });

  it('says when nothing stands out', async () => {
    show({});
    expect(await screen.findByText(/Nothing stands out/)).toBeInTheDocument();
  });

  it('files the side that is in the wrong place', async () => {
    const { onFile, onOpen } = show({ suggestions: [pair('elsewhere', { file_ids: [2] })] });
    expect(await screen.findByText('“Thank you” has no category.')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Thank you' }));
    expect(onOpen).toHaveBeenCalledWith(2);
    fireEvent.click(screen.getByRole('button', { name: 'Match Card payment and Thank you' }));
    await waitFor(() => expect(onFile).toHaveBeenCalledWith([2], 5));
  });

  it.each([
    ['late', { days: 10 }, /10 days apart/],
    ['amount', { difference: 10 }, /differ by £10.00/],
  ])('links a pair that is %s', async (reason, more, why) => {
    const { onLink } = show({ suggestions: [pair(reason, more)] });
    expect(await screen.findByText(why)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /^Link Card payment/ }));
    await waitFor(() => expect(onLink).toHaveBeenCalledWith(1, 2));
  });

  it('files both sides when neither is a transfer yet', async () => {
    const { onFile } = show({ unfiled: [pair('unfiled', { file_ids: [1, 2] })] });
    fireEvent.click(await screen.findByRole('button', { name: /^Match/ }));
    await waitFor(() => expect(onFile).toHaveBeenCalledWith([1, 2], 5));
  });

  it('has nothing to file under without a Transfers category', async () => {
    show({ category_id: null, unfiled: [pair('unfiled', { file_ids: [1, 2], category_id: null })] });
    expect(await screen.findByText(/Add a category called “Transfers”/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Match/ })).not.toBeInTheDocument();
  });

  it('lists the rest by account and month, with statements that may be missing', async () => {
    show({ missing: [{ account_id: 1, account_name: 'Current', month: '2026-03', transfers: [{ ...OUT, is_income: false }], quiet_accounts: ['Card'] }] });
    const section = within(await screen.findByRole('region', { name: 'No other side found' }));
    expect(section.getByText('March 2026')).toBeInTheDocument();
    expect(section.getByText(/nothing from Card this month/)).toBeInTheDocument();
  });

  it('shows what else a match could have been', async () => {
    show({ uncertain: [{ money_out: OUT, money_in: IN, others: [side(3, 'Joint top-up')] }] });
    expect(await screen.findByRole('button', { name: 'Joint top-up' })).toBeInTheDocument();
  });

  it('says why linking was refused', async () => {
    show({ suggestions: [pair('late')] }, {
      onLink: vi.fn().mockRejectedValue({ response: { data: { detail: 'One of these is already split or linked.' } } }),
    });
    fireEvent.click(await screen.findByRole('button', { name: /^Link/ }));
    expect(await screen.findByRole('alert')).toHaveTextContent('already split or linked');
  });

  it('says when the check failed', async () => {
    transfersApi.check.mockRejectedValue(new Error('down'));
    render(<TransferCheck />);
    expect(await screen.findByRole('alert')).toHaveTextContent(/Couldn’t check/);
  });
});
