import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import TaxOverview from './TaxOverview';
import { incomeApi, investmentsApi, taxApi } from '../../../api/client';

vi.mock('../../../api/client', () => ({
  taxApi: { year: vi.fn(), addEntry: vi.fn(), updateEntry: vi.fn(), removeEntry: vi.fn(), setInterestTaxFree: vi.fn() },
  incomeApi: { updateSettings: vi.fn() },
  investmentsApi: { accounts: vi.fn() },
}));

const pay = (over = {}) => ({
  payslip_id: 1, pay_date: '2025-04-28', employer: 'Made Up Widgets Ltd', gross_pay: 5000, taxable_pay: 4750, taxable_worked_out: false,
  income_tax: 850, national_insurance: 230, pension_employee: 250, net_pay: 3670, tax_code: '1257L', ni_code: 'A', ...over,
});
const year = (over = {}) => ({
  start_year: 2025, tax_year: '2025/26', years: [2026, 2025, 2024], is_over: true, file_by: '2027-01-31',
  pay: [pay(), pay({ payslip_id: 2, pay_date: '2025-05-28', taxable_worked_out: true, ni_code: null })],
  pay_totals: { gross_pay: 10000, taxable_pay: 9500, income_tax: 1700, national_insurance: 460, pension_employee: 500, net_pay: 7340 },
  months_without_payslip: [],
  interest_category_ids: [7], interest_categories_suggested: true,
  interest: [
    { bank_account_id: 3, entry_id: null, name: 'Easy saver', amount: 50, tax_free: false },
    { bank_account_id: null, entry_id: 11, name: 'Old account', amount: 12.5, tax_free: true },
  ],
  interest_total: 62.5, interest_taxable: 50,
  entries: [{ id: 21, kind: 'self_employment', name: 'Side work', account_id: null, amount: 1500, expenses: 200, tax_free: false, before_rate_change: false }],
  gains: [{ id: 31, kind: 'capital_gains', name: 'Trading account', account_id: 5, amount: -250.5, expenses: null, tax_free: false, before_rate_change: false }],
  gains_total: -250.5,
  estimate: {
    total_income: 10050, personal_allowance: 12570, taxable_income: 0, income_tax: 120, gains_tax: 30, tax_paid: 100, owed: 50,
    lines: [{ kind: 'earned', amount: 600, rate: 20, tax: 120 }, { kind: 'interest', amount: 50, rate: 0, tax: 0 }],
  },
  ...over,
});
const categories = [{ id: 1, name: 'Income', parent_id: null, subcategories: [{ id: 7, name: 'Bank Interest', parent_id: 1 }] }];

async function show(data = year()) {
  taxApi.year.mockResolvedValue(data);
  render(<MemoryRouter><TaxOverview categories={categories} /></MemoryRouter>);
  await screen.findByRole('heading', { name: `Estimate for ${data.tax_year}` });
}
const table = (name) => within(screen.getByRole('table', { name }));
const button = (name) => screen.getByRole('button', { name });
const type = (label, value) => fireEvent.change(screen.getByLabelText(label), { target: { value } });

beforeEach(() => {
  vi.clearAllMocks();
  [taxApi.addEntry, taxApi.updateEntry, taxApi.removeEntry, taxApi.setInterestTaxFree, incomeApi.updateSettings].forEach(f => f.mockResolvedValue({}));
  investmentsApi.accounts.mockResolvedValue([
    { id: 5, name: 'Trading account', kind: 'investments' }, { id: 6, name: 'Cash pot', kind: 'savings' },
  ]);
});

describe('Tax page', () => {
  it('shows the pay table with each month, the codes and totals', async () => {
    await show();
    const t = table('Pay');
    expect(t.getAllByRole('columnheader').map(h => h.textContent)).toEqual([
      'Month', 'Gross pay', 'Taxable pay', 'PAYE tax', 'NI', 'Pension contribution', 'Net pay', 'Tax code', 'NI code']);
    expect(t.getByRole('row', { name: /April 2025/ })).toHaveTextContent('£5,000.00£4,750.00£850.00£230.00£250.00£3,670.001257LA');
    expect(t.getByRole('row', { name: /May 2025/ })).toHaveTextContent('£4,750.00worked out');
    expect(t.getByRole('row', { name: /^Total/ })).toHaveTextContent('£10,000.00£9,500.00£1,700.00£460.00£500.00£7,340.00');
  });

  it('shows interest, income and capital gains with their totals', async () => {
    await show();
    expect(table('Interest').getByRole('row', { name: /^Total/ })).toHaveTextContent('£50.00 taxable£62.50');
    const income = table('Income');
    expect(income.getByRole('row', { name: /^Pay/ })).toHaveTextContent('£9,500.00');
    expect(income.getByRole('row', { name: /Side work/ })).toHaveTextContent('Self-employed or side income, £200.00 expenses£1,500.00');
    expect(income.getByRole('row', { name: /^Total/ })).toHaveTextContent('£11,062.50');
    expect(table('Capital gains').getByRole('row', { name: /Trading account/ })).toHaveTextContent('−£250.50');
  });

  it('says what is owed, by when, and how it was worked out', async () => {
    await show();
    const estimate = within(screen.getByRole('region', { name: 'Estimate for 2025/26' }));
    expect(estimate.getAllByText('You owe')[0].closest('div')).toHaveTextContent('£50.00');
    expect(estimate.getByText(/pay by 31 Jan 2027/)).toBeInTheDocument();
    expect(estimate.getByText('Interest covered by savings allowances')).toBeInTheDocument();
    expect(estimate.queryByText(/isn’t over/)).not.toBeInTheDocument();
  });

  it('shows a refund, and warns when the year or its payslips are incomplete', async () => {
    const data = year({ is_over: false, months_without_payslip: ['2025-06-06', '2025-07-06', '2025-11-06'] });
    data.estimate.owed = -80;
    await show(data);
    expect(screen.getAllByText('Due back to you')[0].closest('div')).toHaveTextContent('£80.00so far');
    expect(screen.getByText(/This tax year isn’t over/)).toBeInTheDocument();
    expect(screen.getByText(/pay date from 6 Jun 2025 to 5 Aug 2025 and 6 Nov 2025 to 5 Dec 2025\./)).toBeInTheDocument();
  });

  it('keeps the tables for a year without known rates', async () => {
    await show(year({ estimate: null }));
    expect(screen.getByText(/no estimate for this year/)).toBeInTheDocument();
    expect(screen.getByRole('table', { name: 'Pay' })).toBeInTheDocument();
  });

  it('exports the year on screen', async () => {
    await show();
    fireEvent.click(button('Export tax year'));
    expect(screen.getByRole('dialog', { name: 'Export tax year 2025/26' })).toBeInTheDocument();
  });

  it('changes year', async () => {
    await show();
    taxApi.year.mockResolvedValue(year({ start_year: 2024, tax_year: '2024/25', pay: [] }));
    fireEvent.change(screen.getByLabelText('Tax year'), { target: { value: '2024' } });
    expect(await screen.findByRole('heading', { name: 'Estimate for 2024/25' })).toBeInTheDocument();
    expect(taxApi.year).toHaveBeenLastCalledWith(2024);
    expect(screen.getByText(/no payslips in this tax year/i)).toBeInTheDocument();
  });

  it('adds a capital gain against an investment account', async () => {
    await show();
    fireEvent.click(button('+ Add capital gain'));
    const account = screen.getByLabelText('Investment account');
    await waitFor(() => expect(account).toBeEnabled());
    expect(within(account).queryByText('Cash pot')).not.toBeInTheDocument();
    expect(screen.queryByLabelText(/30 October 2024/)).not.toBeInTheDocument();
    fireEvent.click(button('Save'));
    expect(screen.getByText('Choose the investment account.')).toBeInTheDocument();
    expect(taxApi.addEntry).not.toHaveBeenCalled();

    fireEvent.change(account, { target: { value: '5' } });
    type('Capital gain (£)', '-1,250.50');
    fireEvent.click(button('Save'));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(taxApi.addEntry).toHaveBeenCalledWith(2025, {
      kind: 'capital_gains', name: null, account_id: 5, amount: -1250.5, expenses: null, tax_free: false, before_rate_change: false,
    });
    expect(taxApi.year).toHaveBeenLastCalledWith(2025);
  });

  it('asks whether a 2024/25 gain came before the rates went up', async () => {
    await show(year({ start_year: 2024, tax_year: '2024/25' }));
    fireEvent.click(button('+ Add capital gain'));
    expect(screen.getByLabelText(/Sold before 30 October 2024/)).toBeInTheDocument();
    await waitFor(() => expect(screen.getByLabelText('Investment account')).toBeEnabled());
  });

  it('edits income, dropping what a different type doesn’t have', async () => {
    await show();
    fireEvent.click(button('Edit Side work'));
    expect(screen.getByLabelText('Expenses (£, optional)')).toHaveValue('200.00');
    type('Type of income', 'dividends');
    expect(screen.queryByLabelText('Expenses (£, optional)')).not.toBeInTheDocument();
    type('Amount (£)', '-5');
    fireEvent.click(button('Save'));
    expect(screen.getByText('This can’t be less than zero.')).toBeInTheDocument();
    type('Amount (£)', '80');
    fireEvent.click(button('Save'));
    await waitFor(() => expect(taxApi.updateEntry).toHaveBeenCalledWith(21, expect.objectContaining({
      kind: 'dividends', name: 'Side work', amount: 80, expenses: null,
    })));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });

  it('keeps the dialog open and says why when saving is refused', async () => {
    await show();
    taxApi.addEntry.mockRejectedValue({ response: { data: { detail: 'Choose a tax year that has started.' } } });
    fireEvent.click(button('+ Add interest'));
    type('Account', 'Building society');
    type('Amount (£)', '9');
    fireEvent.click(button('Save'));
    expect(await screen.findByText('Choose a tax year that has started.')).toBeInTheDocument();
  });

  it('removes an entry only once confirmed', async () => {
    await show();
    fireEvent.click(button('Remove Old account interest'));
    expect(taxApi.removeEntry).not.toHaveBeenCalled();
    fireEvent.click(button('Remove'));
    await waitFor(() => expect(taxApi.removeEntry).toHaveBeenCalledWith(11));
  });

  it('marks a bank account’s interest as tax-free, and says when that fails', async () => {
    await show();
    fireEvent.click(screen.getByLabelText('Easy saver interest is tax-free'));
    await waitFor(() => expect(taxApi.setInterestTaxFree).toHaveBeenCalledWith(3, true));
    taxApi.setInterestTaxFree.mockRejectedValue(new Error('no'));
    fireEvent.click(screen.getByLabelText('Easy saver interest is tax-free'));
    expect(await screen.findByRole('alert')).toHaveTextContent('Couldn’t save that change');
  });

  it('shows which categories count as interest', async () => {
    await show();
    expect(screen.getByText('Bank Interest (suggested)')).toBeInTheDocument();
    fireEvent.click(button('Change'));
    expect(button('Done')).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByRole('table', { name: 'Interest' })).toBeInTheDocument();
  });
});
