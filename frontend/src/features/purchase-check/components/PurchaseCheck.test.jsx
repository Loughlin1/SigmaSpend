import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render as rtlRender, screen, fireEvent, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router';

const render = (ui) => rtlRender(<MemoryRouter>{ui}</MemoryRouter>);
import PurchaseCheck from './PurchaseCheck';
import { incomeApi, payApi } from '../../../api/client';

vi.mock('../../../api/client', () => ({
  incomeApi: { get: vi.fn(), updateSettings: vi.fn() },
  payApi: { list: vi.fn(), setFrom: vi.fn(), remove: vi.fn() },
}));

const saved = { id: 1, annual_return_pct: 10, birth_date: '1990-01-01', retirement_age: 66 };
const pay = [
  { month: '2024-01', monthly_net_income: 2000, monthly_gross_income: 2600, monthly_hours: 150 },
  { month: '2025-06', monthly_net_income: 3000, monthly_gross_income: 4500, monthly_hours: 150 },
];

const payFact = (label) => screen.getByText(label).closest('div');

describe('PurchaseCheck', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(2026, 0, 1));
    incomeApi.get.mockResolvedValue(saved);
    incomeApi.updateSettings.mockImplementation(async (changes) => ({ ...saved, ...changes }));
    payApi.list.mockResolvedValue(pay);
    payApi.setFrom.mockImplementation(async (month, changes) => ({ ...pay[1], month, ...changes }));
    payApi.remove.mockResolvedValue();
  });
  afterEach(() => vi.useRealTimers());

  async function renderLoaded() {
    render(<PurchaseCheck />);
    await waitFor(() => expect(payFact('Hours a month')).toHaveTextContent('150'));
  }

  it('asks for a price before showing results', async () => {
    await renderLoaded();
    expect(screen.getByText(/Enter a price to see/)).toBeInTheDocument();
  });

  it('shows hours of work, missed growth and cost per use for a price', async () => {
    await renderLoaded();
    fireEvent.change(screen.getByLabelText('Price'), { target: { value: '200' } });

    // £3,000 / 150 h = £20 an hour after tax, £30 before tax → 10 hours.
    expect(screen.getByText('10 hours')).toBeInTheDocument();
    expect(screen.getByText('£20.00/hr')).toBeInTheDocument();
    expect(screen.getByText('£30.00/hr')).toBeInTheDocument();
    expect(screen.getByText('£300.00')).toBeInTheDocument(); // before-tax earnings needed

    // Retire 1 Jan 2056: just under 30 years (counted in 365.25-day years) at 10% → ≈ £3,489.
    expect(screen.getByText(/at 10% a year for 30 years/)).toBeInTheDocument();
    expect(screen.getByText('£3,489')).toBeInTheDocument();

    // 3 years, once a week → 156 uses → £1.28 a use.
    expect(screen.getByText('£1.28')).toBeInTheDocument();
    expect(screen.getByText(/156 uses over 3 years \(once a week\)/)).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText('How often you’ll use it'), { target: { value: 'daily' } });
    expect(screen.getByText(/1,095 uses over 3 years \(every day\)/)).toBeInTheDocument();
  });

  it('ignores a price that is not a number', async () => {
    await renderLoaded();
    fireEvent.change(screen.getByLabelText('Price'), { target: { value: 'abc' } });
    expect(screen.getByLabelText('Price')).toHaveValue('');
  });

  it('shows today’s pay read-only, with a link to change it on the Pay page', async () => {
    await renderLoaded();
    expect(payFact('Take-home a month')).toHaveTextContent('£3,000');
    expect(payFact('Hourly pay after tax')).toHaveTextContent('£20.00');
    expect(screen.queryByRole('textbox', { name: /take-home/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('textbox', { name: /Hours worked/i })).not.toBeInTheDocument();
    expect(screen.getByText(/leave out interest, rent and other income/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Change your pay on the Pay page/ })).toHaveAttribute('href', '/pay');
    expect(payApi.setFrom).not.toHaveBeenCalled();
  });

  it('does not save an out-of-range setting', async () => {
    await renderLoaded();
    fireEvent.click(screen.getByRole('button', { name: 'Change' }));
    const age = screen.getByLabelText('Retirement age');
    fireEvent.change(age, { target: { value: '5' } });
    fireEvent.blur(age);
    expect(age).toHaveAttribute('aria-invalid', 'true');
    expect(incomeApi.updateSettings).not.toHaveBeenCalled();
  });

  it('puts investing and retirement under the item, apart from your pay', async () => {
    await renderLoaded();
    const item = screen.getByRole('region', { name: 'What are you thinking of buying?' });
    const planning = screen.getByRole('region', { name: 'Investing and retirement' });
    const numbers = screen.getByRole('region', { name: 'Your numbers' });
    expect(item.compareDocumentPosition(planning) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    // Set already, so it folds into one sentence; Change opens the fields.
    expect(within(planning).getByText(/Money grows at/)).toHaveTextContent(/10% a year until you retire at 66 in January 2056/);
    expect(within(planning).queryByLabelText('Expected yearly return')).not.toBeInTheDocument();
    const change = within(planning).getByRole('button', { name: 'Change' });
    expect(change).toHaveAttribute('aria-expanded', 'false');
    fireEvent.click(change);
    expect(within(planning).getByLabelText('Expected yearly return')).toBeInTheDocument();
    expect(within(planning).getByRole('button', { name: 'Done' })).toHaveAttribute('aria-expanded', 'true');
    expect(within(numbers).queryByLabelText('Expected yearly return')).not.toBeInTheDocument();
  });

  it('asks for a date of birth when there is none', async () => {
    incomeApi.get.mockResolvedValue({ ...saved, birth_date: null });
    render(<PurchaseCheck />);
    await waitFor(() => expect(payFact('Hours a month')).toHaveTextContent('150'));
    fireEvent.change(screen.getByLabelText('Price'), { target: { value: '50' } });
    expect(screen.getByText(/Add your date of birth to see what this money could grow to/)).toBeInTheDocument();
    expect(screen.getByLabelText('Date of birth')).toBeInTheDocument(); // fields open until it's set
    expect(screen.queryByRole('button', { name: 'Change' })).not.toBeInTheDocument();
  });
});
