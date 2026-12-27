import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import TaxExportDialog from './TaxExportDialog';
import { taxCsvTables } from '../taxPack';
import { downloadCsv } from '../../../utils/csv';

vi.mock('../../../utils/csv', async (original) => ({ ...(await original()), downloadCsv: vi.fn() }));

const DATA = {
  start_year: 2025, tax_year: '2025/26', is_over: false, file_by: '2027-01-31',
  pay: [
    { payslip_id: 1, pay_date: '2025-04-28', employer: 'Made Up Widgets Ltd', gross_pay: 5000, taxable_pay: 4750, taxable_worked_out: true, income_tax: 850, national_insurance: null, pension_employee: 250, net_pay: 3670, tax_code: '1257L', ni_code: null },
  ],
  pay_totals: { gross_pay: 5000, taxable_pay: 4750, income_tax: 850, national_insurance: 0, pension_employee: 250, net_pay: 3670 },
  months_without_payslip: ['2025-05-06'],
  interest: [
    { bank_account_id: 3, entry_id: null, name: 'Easy saver', amount: 50, tax_free: false },
    { bank_account_id: null, entry_id: 11, name: 'ISA', amount: 12.5, tax_free: true },
  ],
  interest_total: 62.5, interest_taxable: 50,
  entries: [{ id: 21, kind: 'self_employment', name: 'Side work', amount: 1500, expenses: 200, tax_free: false }],
  gains: [{ id: 31, kind: 'capital_gains', name: 'Trading account', amount: -250.5, tax_free: false, before_rate_change: true }],
  gains_total: -250.5,
  estimate: {
    personal_allowance: 12570, income_tax: 120, gains_tax: 30, tax_paid: 850, owed: -700,
    lines: [{ kind: 'earned', amount: 600, rate: 20, tax: 120 }],
  },
};
const EMPTY = {
  ...DATA, pay: [], interest: [], entries: [], gains: [], interest_total: 0, interest_taxable: 0, gains_total: 0, estimate: null,
  pay_totals: { gross_pay: 0, taxable_pay: 0, income_tax: 0, national_insurance: 0, pension_employee: 0, net_pay: 0 },
};
const report = () => document.querySelector('.print-report');
const section = (title) => [...report().querySelectorAll('section')].find(s => s.querySelector('h2').textContent === title);

function open(data = DATA) {
  const onClose = vi.fn();
  render(<TaxExportDialog data={data} onClose={onClose} />);
  return onClose;
}

beforeEach(() => { vi.clearAllMocks(); window.print = vi.fn(); });

describe('taxCsvTables', () => {
  const tables = Object.fromEntries(taxCsvTables(DATA).map(t => [t.key, t]));

  it('has a table for each part of the page, with its total', () => {
    expect(Object.keys(tables)).toEqual(['pay', 'interest', 'income', 'capital-gains', 'estimate']);
    Object.values(tables).forEach(t => t.rows.forEach(r => expect(r).toHaveLength(t.headers.length)));
    expect(tables.pay.rows[0]).toEqual(['28/04/2025', 'Made Up Widgets Ltd', 5000, 4750, 850, null, 250, 3670, 'Yes', '1257L', null]);
    expect(tables.interest.rows.at(-1)).toEqual(['Total', 62.5, null]);
    expect(tables.income.rows).toContainEqual(['Side work', 'Self-employed or side income', 1500, 200, 'No']);
    expect(tables.income.rows.at(-1)[2]).toBe(6312.5);
    expect(tables['capital-gains'].rows[0]).toEqual(['Trading account', -250.5, 'Sold before 30 October 2024']);
    expect(tables.estimate.rows.slice(-2)).toEqual([
      ['Already paid through PAYE', null, null, -850], ['Due back to you (estimate)', null, null, 700],
    ]);
  });

  it('leaves out empty tables', () => expect(taxCsvTables(EMPTY)).toEqual([]));
});

describe('TaxExportDialog', () => {
  it('prints everything on the page, with its warnings and what the estimate leaves out', async () => {
    const onClose = open();
    fireEvent.click(screen.getByRole('button', { name: 'Create PDF' }));
    await waitFor(() => expect(window.print).toHaveBeenCalledTimes(1));
    expect(document.title).toBe('sigmaspend-tax-2025-26');
    expect(report()).toHaveTextContent('6 April 2025 to 5 April 2026');
    expect(report()).toHaveTextContent('Due back to you so far£700.00');
    expect(report()).toHaveTextContent('This tax year isn’t over');
    expect(report()).toHaveTextContent('No payslips with a pay date from 6 May 2025 to 5 Jun 2025.');
    expect(report()).not.toHaveTextContent('add them on the Pay page');
    expect(section('Pay')).toHaveTextContent('£5,000.00£4,750.00*£850.00—£250.00£3,670.001257L—');
    expect(section('Interest')).toHaveTextContent('£50.00 taxable');
    expect(section('Income')).toHaveTextContent('Total£6,312.50');
    expect(section('Capital gains')).toHaveTextContent('−£250.50');
    expect(section('How the estimate is worked out')).toHaveTextContent('not tax advice');
    window.dispatchEvent(new Event('afterprint'));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('downloads a table at a time as CSV, moving on to the next', () => {
    const onClose = open();
    fireEvent.click(screen.getByLabelText(/CSV/));
    fireEvent.click(screen.getByRole('button', { name: 'Download CSV' }));
    expect(downloadCsv.mock.calls[0][0]).toBe('sigmaspend-tax-2025-26-pay');
    expect(screen.getByText('Downloaded 1 of 5 tables.')).toBeInTheDocument();
    expect(screen.getByLabelText('Table')).toHaveValue('interest');
    fireEvent.click(screen.getByRole('button', { name: 'Download CSV' }));
    expect(downloadCsv.mock.calls[1][0]).toBe('sigmaspend-tax-2025-26-interest');
    expect(onClose).not.toHaveBeenCalled();
  });

  it('copes with a year that has no figures or known rates', async () => {
    open(EMPTY);
    fireEvent.click(screen.getByLabelText(/CSV/));
    expect(screen.getByText('There’s nothing in this tax year to export.')).toBeInTheDocument();
    fireEvent.click(screen.getByLabelText(/PDF/));
    fireEvent.click(screen.getByRole('button', { name: 'Create PDF' }));
    await waitFor(() => expect(window.print).toHaveBeenCalled());
    expect(report()).toHaveTextContent('There’s no estimate for this year');
  });
});
