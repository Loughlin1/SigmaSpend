import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import Payslips from './Payslips';
import { investmentsApi, payslipApi } from '../../../api/client';

vi.mock('../../../api/client', () => ({
  payslipApi: {
    list: vi.fn(), read: vi.fn(), create: vi.fn(), update: vi.fn(), remove: vi.fn(),
    transactions: vi.fn(), chooseTransaction: vi.fn(),
  },
  investmentsApi: { accounts: vi.fn() },
}));

// Made-up figures throughout.
const figures = {
  gross_pay: 3600, income_tax: 458.4, national_insurance: 204.16, pension_employee: 180, pension_employer: 108,
  other_deductions: 105.04, net_pay: 2652.4,
};
const slip = (id, pay_date, tax_year, extra = {}) => ({
  id, pay_date, tax_year, employer: 'Made Up Widgets Ltd', period: null, ...figures, pension_before_gross: false,
  pension_account_id: null, deductions: [{ name: 'Student Loan', amount: 105.04 }], unexplained: 0,
  bank: { status: 'matched', difference: 0, chosen: false, transaction: { id: 9, date: pay_date, description: 'PAY', amount: 2652.4 } },
  ...extra,
});
const totals = (tax_year, count) => ({
  tax_year, count, ...Object.fromEntries(Object.entries(figures).map(([k, v]) => [k, v * count])),
});
const list = {
  payslips: [
    slip(3, '2026-08-28', '2026/27', { unexplained: -5, bank: { status: 'none', difference: null, transaction: null, chosen: false } }),
    slip(2, '2026-07-28', '2026/27', {
      bank: { status: 'differs', difference: -52.4, chosen: false, transaction: { id: 8, date: '2026-07-28', description: 'PAY', amount: 2600 } },
    }),
    slip(1, '2026-03-28', '2025/26'),
  ],
  tax_years: [totals('2026/27', 2), totals('2025/26', 1)],
  total: totals(null, 3),
};
const field = (value) => ({ value, status: 'read' });
const reading = {
  needs_password: false, has_text: true, file_hash: 'f'.repeat(64),
  fields: {
    employer: field('Made Up Widgets Ltd'), pay_date: field('2026-09-28'), period: field('Period 6'), gross_pay: field(3600),
    income_tax: field(458.4), national_insurance: { value: null, status: 'unclear', options: [
      { value: 204.16, label: 'NIC', to_date: false }, { value: 1020.8, label: 'NIC', to_date: true }] }, pension_employee: field(180),
    pension_employer: field(108), net_pay: field(2652.4),
  },
  deductions: [{ name: 'Student Loan', amount: 105.04 }], pension_before_gross: false, pension_account_id: null,
};
const refuse = (detail) => Object.assign(new Error('no'), { response: { data: { detail } } });
const pdf = new File(['made up'], 'payslip.pdf', { type: 'application/pdf' });

const rowFor = (day) => screen.getByText(day, { selector: 'th' }).closest('tr');

async function upload() {
  fireEvent.click(screen.getByRole('button', { name: '+ Add payslip' }));
  fireEvent.change(screen.getByLabelText('Payslip (PDF)'), { target: { files: [pdf] } });
  fireEvent.click(screen.getByRole('button', { name: 'Read payslip' }));
}

describe('Payslips', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    URL.createObjectURL = vi.fn(() => 'http://localhost/made-up');
    URL.revokeObjectURL = vi.fn();
    payslipApi.list.mockResolvedValue(list);
    payslipApi.read.mockResolvedValue(reading);
    payslipApi.create.mockResolvedValue({});
    payslipApi.update.mockResolvedValue({});
    payslipApi.chooseTransaction.mockResolvedValue({});
    investmentsApi.accounts.mockResolvedValue([
      { id: 4, name: 'Workplace pension', kind: 'investments', is_closed: false },
      { id: 5, name: 'Easy access', kind: 'savings', is_closed: false },
    ]);
  });

  it('shows the latest tax year, then any other or all time', async () => {
    render(<Payslips />);
    const picker = await screen.findByLabelText('Tax year');
    expect(picker).toHaveValue('2026/27');
    expect(screen.getByText('Income tax', { selector: 'dt *' }).closest('div')).toHaveTextContent('£916.80');
    expect(screen.getByText('Pension', { selector: 'dt *' }).closest('div')).toHaveTextContent('£576.00£360.00 from you, £216.00 from your employer');
    expect(screen.queryByText('28 Mar 2026', { selector: 'th' })).not.toBeInTheDocument();

    fireEvent.change(picker, { target: { value: '2025/26' } });
    expect(rowFor('28 Mar 2026')).toBeInTheDocument();
    fireEvent.change(picker, { target: { value: 'all' } });
    const years = within(screen.getByRole('table', { name: 'Totals by tax year' }));
    expect(years.getAllByRole('row').map(r => r.querySelector('th').textContent)).toEqual([
      'Tax year', '2026/27 (2 payslips)', '2025/26 (1 payslip)', 'All time (3 payslips)']);
  });

  it('explains every term in a tooltip', async () => {
    render(<Payslips />);
    fireEvent.change(await screen.findByLabelText('Tax year'), { target: { value: 'all' } });
    const terms = document.querySelectorAll('dt, thead th');
    expect(terms).toHaveLength(5 + 8 + 10); // totals, tax years, payslips
    terms.forEach(t => {
      if (t.textContent === 'Actions') return;
      fireEvent.click(within(t).getByRole('button'));
      expect(screen.getByRole('tooltip').textContent.length).toBeGreaterThan(20);
      fireEvent.blur(within(t).getByRole('button'));
    });
    fireEvent.click(within(screen.getByRole('table', { name: 'Payslips' })).getByRole('button', { name: 'Employer pension' }));
    expect(screen.getByRole('tooltip')).toHaveTextContent('What your employer adds to your pension');
  });

  it('shows both checks for each payslip', async () => {
    render(<Payslips />);
    await screen.findByLabelText('Tax year');
    expect(rowFor('28 Aug 2026')).toHaveTextContent('Net pay is £5.00 less than gross minus deductions');
    expect(rowFor('28 Aug 2026')).toHaveTextContent('No transaction found');
    expect(rowFor('28 Jul 2026')).toHaveTextContent('Adds up');
    expect(rowFor('28 Jul 2026')).toHaveTextContent('Amount differs: £52.40 less received');
  });

  it('has figures checked before saving, with unread ones flagged', async () => {
    render(<Payslips />);
    await screen.findByLabelText('Tax year');
    await upload();
    const dialog = await screen.findByRole('dialog', { name: 'Check your payslip' });
    expect(payslipApi.read).toHaveBeenCalledWith(pdf, '');
    expect(payslipApi.create).not.toHaveBeenCalled();
    const ni = within(dialog).getByLabelText('National Insurance (£)');
    expect(ni).toHaveValue('');
    expect(ni).toHaveAccessibleDescription(/Unclear which is right. Choose one below/);
    expect(within(dialog).getByRole('status')).toHaveTextContent('Net pay is £204.16 less');
    fireEvent.change(ni, { target: { value: '204.16' } });
    expect(within(dialog).getByRole('status')).toHaveTextContent('✓ Adds up');
    await within(dialog).findByRole('option', { name: 'Workplace pension' });
    expect(within(dialog).queryByRole('option', { name: 'Easy access' })).not.toBeInTheDocument();
    fireEvent.change(within(dialog).getByLabelText('Pension account'), { target: { value: '4' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save payslip' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(payslipApi.create).toHaveBeenCalledWith(expect.objectContaining({
      national_insurance: 204.16, pension_account_id: 4, file_hash: reading.file_hash,
    }));
    expect(payslipApi.list).toHaveBeenCalledTimes(2);
  });

  it('fills in an unclear figure from the amounts found', async () => {
    render(<Payslips />);
    await screen.findByLabelText('Tax year');
    await upload();
    const choices = within(await screen.findByRole('group', { name: 'Amounts found for National Insurance' }));
    const [period, toDate] = choices.getAllByRole('button');
    expect(period).toHaveTextContent('£204.16NIC✓ Makes the payslip add up');
    expect(toDate).toHaveTextContent(/^£1,020.80NIC, year to date$/);
    fireEvent.click(toDate);
    expect(screen.getByLabelText('National Insurance (£)')).toHaveValue('1020.80');
    fireEvent.click(period); // can change your mind
    expect(screen.getByLabelText('National Insurance (£)')).toHaveValue('204.16');
    expect(period).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('status')).toHaveTextContent('✓ Adds up');
    expect(payslipApi.create).not.toHaveBeenCalled();
  });

  it('shows the PDF beside the figures, and lets go of it on closing', async () => {
    render(<Payslips />);
    await screen.findByLabelText('Tax year');
    await upload();
    expect(await screen.findByTitle('Your payslip PDF')).toHaveAttribute('src', 'http://localhost/made-up#navpanes=0&view=FitH');
    expect(URL.createObjectURL.mock.calls[0][0].type).toBe('application/pdf');
    expect(URL.revokeObjectURL).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('http://localhost/made-up');
  });

  it('asks for a locked PDF’s password', async () => {
    payslipApi.read.mockResolvedValueOnce({ needs_password: true }).mockResolvedValueOnce({ needs_password: true });
    render(<Payslips />);
    await screen.findByLabelText('Tax year');
    await upload();
    fireEvent.change(await screen.findByLabelText('PDF password'), { target: { value: 'wrong' } });
    fireEvent.click(screen.getByRole('button', { name: 'Read payslip' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('didn’t open the PDF');
    fireEvent.change(screen.getByLabelText('PDF password'), { target: { value: 'made-up' } });
    fireEvent.click(screen.getByRole('button', { name: 'Read payslip' }));
    await screen.findByRole('dialog', { name: 'Check your payslip' });
    expect(payslipApi.read).toHaveBeenLastCalledWith(pdf, 'made-up');
  });

  it('says when a payslip was already added', async () => {
    payslipApi.read.mockRejectedValue(refuse('You’ve already added this payslip.'));
    render(<Payslips />);
    await screen.findByLabelText('Tax year');
    await upload();
    expect(await screen.findByRole('alert')).toHaveTextContent('You’ve already added this payslip.');
  });

  it('edits a payslip, and won’t save one with a figure missing', async () => {
    render(<Payslips />);
    fireEvent.click(await screen.findByRole('button', { name: 'Edit payslip for 28 Jul 2026' }));
    const dialog = screen.getByRole('dialog', { name: 'Edit payslip' });
    const net = within(dialog).getByLabelText('Net pay (£)');
    fireEvent.change(net, { target: { value: '' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save' }));
    expect(net).toHaveAccessibleDescription('Enter the net pay.');
    expect(payslipApi.update).not.toHaveBeenCalled();
    fireEvent.change(net, { target: { value: '2,600' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Remove deduction 1' }));
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(payslipApi.update).toHaveBeenCalledWith(2, expect.objectContaining({ net_pay: 2600, deductions: [] })));
    expect(payslipApi.update.mock.calls[0][1]).not.toHaveProperty('file_hash');
  });

  it('lets you pick the transaction', async () => {
    payslipApi.transactions.mockResolvedValue([{ id: 7, date: '2026-09-02', description: 'LATE PAY', amount: 2652.4, account_name: 'Current' }]);
    render(<Payslips />);
    fireEvent.click(await screen.findByRole('button', { name: 'Choose the transaction for 28 Aug 2026' }));
    fireEvent.click(await screen.findByLabelText(/LATE PAY/));
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(payslipApi.chooseTransaction).toHaveBeenCalledWith(3, 7));
  });

  it('removes a payslip after asking', async () => {
    payslipApi.remove.mockResolvedValue();
    render(<Payslips />);
    fireEvent.click(await screen.findByRole('button', { name: 'Remove payslip for 28 Aug 2026' }));
    expect(payslipApi.remove).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Remove' }));
    await waitFor(() => expect(payslipApi.remove).toHaveBeenCalledWith(3));
  });

  it('explains itself when there are none', async () => {
    payslipApi.list.mockResolvedValue({ payslips: [], tax_years: [], total: totals(null, 0) });
    render(<Payslips />);
    expect(await screen.findByText(/No payslips yet/)).toBeInTheDocument();
    expect(screen.queryByLabelText('Tax year')).not.toBeInTheDocument();
  });
});
