import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import AccountDialog from './AccountDialog';
import { accountsApi } from '../../../api/client';

vi.mock('../../../api/client', () => ({
  accountsApi: { createAccount: vi.fn(), updateAccount: vi.fn() },
}));

vi.mock('../hooks/useBanks', () => ({
  default: () => ({
    loading: false,
    banks: [
      { name: 'Monzo', default_amount_style: 'single_column', default_mappings: { date_column: 'Date', description_column: 'Name', amount_column: 'Amount' } },
      { name: 'Amex', default_amount_style: 'split_columns', default_invert_amounts: true, default_mappings: { amount_out_column: 'Charges', amount_in_column: 'Payments' } },
    ],
  }),
}));

const ACCOUNT = {
  account_id: 7,
  account_name: 'Joint',
  bank_name: 'Monzo',
  amount_style: 'single_column',
  invert_amounts: false,
  mappings: { date_column: 'Date', description_column: 'Name', amount_column: 'Amount', extra_key: 'kept' },
};

describe('AccountDialog', () => {
  beforeEach(() => vi.clearAllMocks());

  it('says what is missing instead of saving an empty account', async () => {
    const onSaved = vi.fn();
    render(<AccountDialog onSaved={onSaved} onClose={() => {}} />);
    fireEvent.click(screen.getByRole('button', { name: 'Add account' }));
    expect(await screen.findByText('Give the account a name')).toBeInTheDocument();
    expect(screen.getByText('Choose the bank')).toBeInTheDocument();
    expect(accountsApi.createAccount).not.toHaveBeenCalled();
  });

  it('fills in a bank’s usual layout and columns when the bank is picked', async () => {
    accountsApi.createAccount.mockResolvedValueOnce({});
    const onSaved = vi.fn();
    render(<AccountDialog onSaved={onSaved} onClose={() => {}} />);
    fireEvent.change(screen.getByLabelText('Account name'), { target: { value: 'Amex Gold' } });
    fireEvent.change(screen.getByLabelText('Bank'), { target: { value: 'Amex' } });

    expect(screen.getByRole('button', { name: 'Separate in and out' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByLabelText('Money out')).toHaveValue('Charges');
    expect(screen.getByLabelText(/It’s a credit card/)).toBeChecked();

    fireEvent.click(screen.getByRole('button', { name: 'Add account' }));
    await waitFor(() => expect(accountsApi.createAccount).toHaveBeenCalledWith({
      account_name: 'Amex Gold',
      bank_name: 'Amex',
      amount_style: 'split_columns',
      invert_amounts: true,
      is_savings: false,
      mappings: { date_column: 'Date', description_column: 'Description', amount_out_column: 'Charges', amount_in_column: 'Payments' },
    }));
    expect(onSaved).toHaveBeenCalled();
  });

  it('edits an account, keeping mapping keys it doesn’t show', async () => {
    accountsApi.updateAccount.mockResolvedValueOnce({});
    render(<AccountDialog account={ACCOUNT} onSaved={vi.fn()} onClose={() => {}} />);
    expect(screen.getByRole('heading', { name: 'Edit Joint' })).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Account name'), { target: { value: 'Joint account' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save changes' }));
    await waitFor(() => expect(accountsApi.updateAccount).toHaveBeenCalledWith(7, expect.objectContaining({
      account_name: 'Joint account',
      mappings: { date_column: 'Date', description_column: 'Name', amount_column: 'Amount', extra_key: 'kept' },
    })));
  });

  it('marks an account as a savings account', async () => {
    accountsApi.updateAccount.mockResolvedValueOnce({});
    render(<AccountDialog account={ACCOUNT} onSaved={vi.fn()} onClose={() => {}} />);
    fireEvent.click(screen.getByLabelText(/It’s a savings account/));
    fireEvent.click(screen.getByRole('button', { name: 'Save changes' }));
    await waitFor(() => expect(accountsApi.updateAccount).toHaveBeenCalledWith(7, expect.objectContaining({ is_savings: true })));
  });

  it('shows the server’s reason when saving fails', async () => {
    accountsApi.updateAccount.mockRejectedValueOnce({ response: { data: { detail: 'Name already used' } } });
    render(<AccountDialog account={ACCOUNT} onSaved={vi.fn()} onClose={() => {}} />);
    fireEvent.click(screen.getByRole('button', { name: 'Save changes' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Name already used');
  });

  it('closes on Escape', () => {
    const onClose = vi.fn();
    render(<AccountDialog onSaved={vi.fn()} onClose={onClose} />);
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(onClose).toHaveBeenCalled();
  });
});
