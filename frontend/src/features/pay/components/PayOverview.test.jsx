import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import PayOverview from './PayOverview';
import { incomeApi, payApi, expenseApi } from '../../../api/client';

vi.mock('../../../api/client', () => ({
  incomeApi: { get: vi.fn(), updateSettings: vi.fn() },
  payApi: { list: vi.fn(), setFrom: vi.fn(), remove: vi.fn() },
  expenseApi: { getSummary: vi.fn() },
  payslipApi: { list: vi.fn().mockResolvedValue({ payslips: [], tax_years: [], total: null }) },
  investmentsApi: { accounts: vi.fn() },
}));
vi.mock('../../../components/ui/CategoryPicker/CategoryPicker', () => ({
  default: ({ value, onChange, ariaLabel }) => (
    <input aria-label={ariaLabel} value={value} onChange={e => onChange(e.target.value)} />
  ),
}));

const categories = [{ id: 1, name: 'Income', subcategories: [{ id: 2, name: 'Salary' }, { id: 3, name: 'Freelance' }] }];

const today = new Date(2026, 8, 15); // September 2026
const periods = [
  { month: '2025-01', monthly_net_income: 3000, monthly_gross_income: 4200, monthly_hours: 150 },
  { month: '2026-07', monthly_net_income: 3300, monthly_gross_income: 4600, monthly_hours: 150 },
];

const takeHomeTile = () => screen.getByText('Take-home a month').closest('.stat-tile');

describe('PayOverview', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    incomeApi.get.mockResolvedValue({ id: 1, annual_return_pct: 7, birth_date: null, retirement_age: 67, pay_category_ids: [2] });
    incomeApi.updateSettings.mockImplementation(async (changes) => ({ id: 1, annual_return_pct: 7, retirement_age: 67, ...changes }));
    expenseApi.getSummary.mockResolvedValue([
      { period: '2026-08', type: 'subcategory', category_name: 'Salary', total_income: 3300 },
      { period: '2026-09', type: 'subcategory', category_name: 'Salary', total_income: 3450 },
    ]);
    payApi.list.mockResolvedValue(periods);
    payApi.setFrom.mockImplementation(async (month, changes) => ({ month, ...changes }));
    payApi.remove.mockResolvedValue();
  });

  it('shows today’s pay with the change since the last pay rise', async () => {
    render(<PayOverview today={today} categories={categories} />);
    await waitFor(() => expect(takeHomeTile()).toHaveTextContent('£3,300'));
    expect(screen.getByText(/▲ £300 \(10\.0%\) since Jul 2026/)).toBeInTheDocument();
    expect(screen.getByText('Hourly pay after tax').closest('.stat-tile')).toHaveTextContent('£22.00'); // £3,300 / 150 h
    expect(screen.getByText(/£1,300 \(28\.3%\) tax and deductions/)).toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'Pay over time' })).not.toBeInTheDocument();
  });

  it('has no investing and retirement settings', async () => {
    render(<PayOverview today={today} categories={categories} />);
    await waitFor(() => expect(takeHomeTile()).toHaveTextContent('£3,300'));
    expect(screen.queryByText('Investing and retirement')).not.toBeInTheDocument();
    expect(screen.queryByLabelText('Retirement age')).not.toBeInTheDocument();
  });

  it('shows pay received against the expected take-home, and opens a month’s transactions', async () => {
    const onOpenTransactions = vi.fn();
    render(<PayOverview today={today} categories={categories} onOpenTransactions={onOpenTransactions} />);
    const card = screen.getByRole('region', { name: 'Pay received' });
    // The figures are in the "Show as table" rows (collapsed, so hidden from the accessibility tree).
    const row = (month) => within(card).getByRole('button', { name: month, hidden: true }).closest('tr');
    await waitFor(() => expect(row('Sept 2026')).toHaveTextContent('£3,450£3,300+£150'));
    expect(expenseApi.getSummary).toHaveBeenCalledWith(expect.objectContaining({ group_by: 'month', end_date: '2026-09-30' }));
    fireEvent.click(within(card).getByRole('button', { name: 'Aug 2026', hidden: true }));
    expect(onOpenTransactions).toHaveBeenCalledWith({
      category: 'Salary', is_income: true, start_date: '2026-08-01', end_date: '2026-08-31',
    });
  });

  it('saves the categories that count as pay', async () => {
    render(<PayOverview today={today} categories={categories} />);
    await waitFor(() => expect(takeHomeTile()).toHaveTextContent('£3,300'));
    // Chosen categories fold into one line; the picker opens with Change.
    expect(await screen.findByText('Categories that count as pay:')).toBeInTheDocument();
    expect(screen.getByText('Categories that count as pay:').closest('p')).toHaveTextContent('Salary');
    expect(screen.queryByLabelText('Categories that count as pay')).not.toBeInTheDocument();
    const change = screen.getByRole('button', { name: 'Change' });
    expect(change).toHaveAttribute('aria-expanded', 'false');
    fireEvent.click(change);
    expect(screen.getByRole('button', { name: 'Done' })).toHaveAttribute('aria-expanded', 'true');
    fireEvent.change(screen.getByLabelText('Categories that count as pay'), { target: { value: '1' } });
    await waitFor(() => expect(incomeApi.updateSettings).toHaveBeenCalledWith({ pay_category_ids: [1] }));
  });

  it('splits pay received by source when there is more than one', async () => {
    incomeApi.get.mockResolvedValue({ id: 1, annual_return_pct: 7, retirement_age: 67, pay_category_ids: [3, 2] });
    expenseApi.getSummary.mockResolvedValue([
      { period: '2026-09', type: 'subcategory', category_name: 'Salary', total_income: 3300 },
      { period: '2026-09', type: 'subcategory', category_name: 'Freelance', total_income: 450 },
    ]);
    const onOpenTransactions = vi.fn();
    render(<PayOverview today={today} categories={categories} onOpenTransactions={onOpenTransactions} />);
    const card = screen.getByRole('region', { name: 'Pay received' });
    const key = await within(card).findByRole('list', { name: 'Chart key' });
    await waitFor(() => expect(key).toHaveTextContent('Salary £3,300'));
    expect(key).toHaveTextContent('Freelance £450');
    expect(key.textContent.indexOf('Salary')).toBeLessThan(key.textContent.indexOf('Freelance')); // biggest first
    const row = within(card).getByRole('button', { name: 'Sept 2026', hidden: true }).closest('tr');
    expect(row).toHaveTextContent('£3,300£450£3,750£3,300+£450');
    fireEvent.click(within(card).getByRole('button', { name: 'Sept 2026', hidden: true }));
    expect(onOpenTransactions).toHaveBeenCalledWith(expect.objectContaining({ category: 'Salary,Freelance' }));
  });

  it('asks for a category when none is chosen', async () => {
    incomeApi.get.mockResolvedValue({ id: 1, annual_return_pct: 7, retirement_age: 67, pay_category_ids: [] });
    render(<PayOverview today={today} categories={categories} />);
    expect(await screen.findByText(/Choose the category or subcategory your pay goes into/)).toBeInTheDocument();
    expect(screen.getByLabelText('Categories that count as pay')).toBeInTheDocument(); // picker open
    expect(screen.queryByRole('button', { name: 'Change' })).not.toBeInTheDocument();
    expect(expenseApi.getSummary).not.toHaveBeenCalled();
  });

  it('lists the pay history newest first', async () => {
    render(<PayOverview today={today} categories={categories} />);
    const history = screen.getByRole('region', { name: 'Pay history' });
    const table = await within(history).findByRole('table');
    await waitFor(() => expect(within(table).getAllByRole('row')).toHaveLength(3));
    const [, newest, oldest] = within(table).getAllByRole('row');
    expect(newest).toHaveTextContent('July 2026');
    expect(newest).toHaveTextContent('+£300 (10.0%)');
    expect(oldest).toHaveTextContent('January 2025');
  });

  it('adds a pay change for an earlier month', async () => {
    render(<PayOverview today={today} categories={categories} adding onAddingChange={() => {}} />);
    const dialog = await screen.findByRole('dialog', { name: 'Add a pay change' });
    await waitFor(() => expect(within(dialog).getByLabelText('Take-home pay a month (£)')).toHaveValue(''));
    fireEvent.change(within(dialog).getByLabelText('Starts in'), { target: { value: '2025-09' } });
    fireEvent.change(within(dialog).getByLabelText('Take-home pay a month (£)'), { target: { value: '3100' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Add pay change' }));
    await waitFor(() => expect(payApi.setFrom).toHaveBeenCalledWith('2025-09', {
      monthly_net_income: 3100, monthly_gross_income: null, monthly_hours: null,
    }));
  });

  it('won’t add a second change for the same month', async () => {
    render(<PayOverview today={today} categories={categories} adding onAddingChange={() => {}} />);
    await waitFor(() => expect(takeHomeTile()).toHaveTextContent('£3,300'));
    const dialog = screen.getByRole('dialog', { name: 'Add a pay change' });
    fireEvent.change(within(dialog).getByLabelText('Starts in'), { target: { value: '2026-07' } });
    fireEvent.change(within(dialog).getByLabelText('Take-home pay a month (£)'), { target: { value: '3500' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Add pay change' }));
    expect(await within(dialog).findByRole('alert')).toHaveTextContent(/already have a pay change from July 2026/);
    expect(payApi.setFrom).not.toHaveBeenCalled();
  });

  it('edits a pay change', async () => {
    render(<PayOverview today={today} categories={categories} />);
    fireEvent.click(await screen.findByRole('button', { name: 'Edit pay from January 2025' }));
    const dialog = screen.getByRole('dialog', { name: 'Pay from January 2025' });
    expect(within(dialog).getByLabelText('Take-home pay a month (£)')).toHaveValue('3000');
    fireEvent.change(within(dialog).getByLabelText('Hours worked a month (optional)'), { target: { value: '140' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(payApi.setFrom).toHaveBeenCalledWith('2025-01', {
      monthly_net_income: 3000, monthly_gross_income: 4200, monthly_hours: 140,
    }));
  });

  it('removes a pay change after confirming', async () => {
    render(<PayOverview today={today} categories={categories} />);
    fireEvent.click(await screen.findByRole('button', { name: 'Remove pay from July 2026' }));
    fireEvent.click(screen.getByRole('button', { name: 'Remove' }));
    await waitFor(() => expect(payApi.remove).toHaveBeenCalledWith('2026-07'));
    await waitFor(() => expect(takeHomeTile()).toHaveTextContent('£3,000'));
  });
});
