import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import PropertyPlanner from './PropertyPlanner';
import { expenseApi, incomeApi, investmentsApi, payApi, propertyApi } from '../../../api/client';

vi.mock('../../../api/client', () => ({
  incomeApi: { get: vi.fn() },
  payApi: { list: vi.fn() },
  investmentsApi: { summary: vi.fn(), transactions: vi.fn() },
  expenseApi: { getSummary: vi.fn() },
  propertyApi: { get: vi.fn(), update: vi.fn() },
}));

const today = new Date(2026, 8, 15);
const accounts = [
  { id: 1, name: 'Stocks ISA', kind: 'investments', balance: 20_000, balance_date: '2026-08-31', is_closed: false },
  { id: 2, name: 'Easy access', kind: 'savings', balance: 50_000, balance_date: '2026-08-31', is_closed: false },
  { id: 3, name: 'Old saver', kind: 'savings', balance: 9_000, balance_date: '2024-08-31', is_closed: true },
];

const monthOf = (housing, other) => [
  { period: '2026-08', type: 'total', total_income: 3100, total_expenses: housing + other, net: 0 },
  { period: '2026-08', type: 'category', category_name: 'Housing', total_income: 0, total_expenses: housing },
  { period: '2026-08', type: 'category', category_name: 'Groceries', total_income: 0, total_expenses: other },
];

const tile = (label) => screen.getAllByText(label).map(el => el.closest('.stat-tile')).find(Boolean);
const change = (label, value) => {
  const input = screen.getByLabelText(label);
  fireEvent.change(input, { target: { value } });
  fireEvent.blur(input);
};
async function show(plan = {}) {
  propertyApi.get.mockResolvedValue(plan);
  render(<MemoryRouter><PropertyPlanner today={today} /></MemoryRouter>);
  await screen.findByRole('group', { name: 'What to plan' });
}

describe('PropertyPlanner', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(console, 'error').mockImplementation(() => {});
    incomeApi.get.mockResolvedValue({ birth_date: '1990-01-01', retirement_age: 60 });
    payApi.list.mockResolvedValue([{ month: '2026-01', monthly_net_income: 3100, monthly_gross_income: 4000, monthly_hours: 150 }]);
    investmentsApi.summary.mockResolvedValue({ accounts, contributions: { end_month: '2026-08' } });
    investmentsApi.transactions.mockResolvedValue({ transactions: [
      { amount: 6000, is_income: false, kind: 'saving', linked_account_id: 2 },
      { amount: 2400, is_income: false, kind: 'investing', linked_account_id: 1 },
    ] });
    expenseApi.getSummary.mockResolvedValue(monthOf(1200, 800));
    propertyApi.update.mockImplementation(async (c) => c);
  });

  it('starts from your pay, open savings accounts and three months of spending kept back', async () => {
    await show();
    expect(tile('Cash to use')).toHaveTextContent('£44,000');
    expect(tile('Cash to use')).toHaveTextContent('after keeping back £6,000');
    expect(screen.getByLabelText('Keep back for emergencies')).toHaveValue('6,000');
    expect(tile('Largest mortgage')).toHaveTextContent('£216,000');
    expect(tile('Most you could borrow for')).toHaveTextContent('£255,000');
    expect(tile('Comfortable price')).toHaveTextContent('Held back by monthly cost');
    expect(screen.getByRole('checkbox', { name: /Easy access/ })).toBeChecked();
    expect(screen.getByRole('checkbox', { name: /Stocks ISA/ })).not.toBeChecked();
    expect(screen.queryByText('Old saver')).not.toBeInTheDocument();
    expect(screen.getByText(/Within reach/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Reset everything' })).not.toBeInTheDocument();
  });

  it('asks for 12 whole months of spending', async () => {
    await show();
    expect(expenseApi.getSummary).toHaveBeenCalledWith({ group_by: 'month', start_date: '2025-09-01', end_date: '2026-08-31' });
  });

  it('counts another account when ticked, and saves the choice', async () => {
    await show();
    fireEvent.click(screen.getByRole('checkbox', { name: /Stocks ISA/ }));
    expect(tile('Cash to use')).toHaveTextContent('£64,000');
    await waitFor(() => expect(propertyApi.update).toHaveBeenCalledWith({ account_ids: [2, 1] }));
  });

  it('says how much more to save for a home out of reach', async () => {
    await show();
    change('Price', '300000');
    expect(screen.getByRole('heading', { name: 'A home at £300,000' })).toBeInTheDocument();
    // 84,000 + 4,550 − 44,000 = 44,550, at £500 a month = 90 months.
    expect(screen.getByText(/another £44,550 in cash/)).toHaveTextContent('about 7 years 6 months at £500 a month');
    await waitFor(() => expect(propertyApi.update).toHaveBeenCalledWith({ price: 300000 }));
  });

  it('counts what goes into investments once you tick them', async () => {
    await show({ price: 300_000, account_ids: [1, 2] });
    // 88,550 − 64,000 = 24,550, at £700 a month = 36 months.
    expect(investmentsApi.transactions).toHaveBeenCalledWith({ start_date: '2025-09-01', end_date: '2026-08-31' });
    expect(screen.getByText(/another £24,550 in cash/)).toHaveTextContent('about 3 years at £700 a month');
  });

  it('starts from your housing spending as the cost that stops, unless you keep that home', async () => {
    await show({ price: 200_000 });
    expect(screen.getByLabelText('Housing costs that would stop')).toHaveValue('1,200');
    expect(screen.getByText(/^Your other spending/).closest('div')).toHaveTextContent('−£800');
    fireEvent.change(screen.getByLabelText('You’re'), { target: { value: 'additional' } });
    expect(screen.getByLabelText('Housing costs that would stop')).toHaveValue('0');
    expect(screen.getByText(/^Your other spending/).closest('div')).toHaveTextContent('−£2,000');
  });

  it('never calls a price comfortable that your spending can’t cover', async () => {
    expenseApi.getSummary.mockResolvedValue(monthOf(0, 2300)); // leaves £800, under the 40% share
    await show();
    expect(tile('Comfortable price')).toHaveTextContent('Held back by your other spending');
    expect(screen.getByText(/Within reach/)).toBeInTheDocument();
    expect(screen.getByText(/None found in your spending/)).toBeInTheDocument();
    change('Price', '200000');
    expect(screen.getByText(/Possible, but a stretch/).closest('p')).toHaveTextContent(/you’d be £[\d,]+ short each month/);
  });

  it('warns when nothing is kept back', async () => {
    await show({ price: 200_000, keep_back: 0 });
    expect(screen.getByText(/nothing kept back for emergencies/)).toBeInTheDocument();
    change('Deposit', '30000');
    expect(screen.queryByText(/nothing kept back for emergencies/)).not.toBeInTheDocument();
  });

  it('shows the comfortable price at a higher rate', async () => {
    await show();
    expect(tile('Comfortable price')).toHaveTextContent(/If your rate were 7.9%, it would be £1\d\d,\d{3}/);
  });

  it('says when cash doesn’t cover the costs, and calls the price an example', async () => {
    await show({ account_ids: [] });
    expect(tile('Comfortable price')).toHaveTextContent('£0');
    expect(tile('Comfortable price')).toHaveTextContent('doesn’t cover the costs of buying');
    expect(screen.getByText('An example price, to show the costs')).toBeInTheDocument();
    expect(screen.queryByText('Starts at your comfortable price')).not.toBeInTheDocument();
  });

  it('asks for the partner figure that’s missing', async () => {
    await show({ partner_gross_yearly: 30_000 });
    expect(tile('Comfortable price')).toHaveTextContent('Too low until you add your partner’s take-home');
    expect(screen.getByText(/your comfortable price depends on it/)).toBeInTheDocument();
    change('Partner’s monthly take-home', '2000');
    expect(tile('Comfortable price')).not.toHaveTextContent('Too low');
  });

  it('leaves out finishing early when overpaying is too small to', async () => {
    await show({ price: 240_000, overpayment_monthly: 1 });
    expect(screen.getByText(/Overpaying saves/)).not.toHaveTextContent('early');
  });

  it('warns when the monthly cost is over budget', async () => {
    await show({ price: 255_000 });
    expect(screen.getByText(/Possible, but a stretch/)).toBeInTheDocument();
  });

  it('changes the tax with the nation and buyer', async () => {
    await show({ price: 300_000 });
    const buy = screen.getByRole('table', { name: 'Cost to buy' });
    expect(within(buy).getByRole('row', { name: /Stamp Duty/ })).toHaveTextContent('£0');
    fireEvent.change(screen.getByLabelText('You’re'), { target: { value: 'additional' } });
    expect(within(buy).getByRole('row', { name: /Stamp Duty/ })).toHaveTextContent('£20,000');
    fireEvent.change(screen.getByLabelText('Where'), { target: { value: 'wales' } });
    expect(within(buy).getByRole('row', { name: /Land Transaction Tax/ })).toHaveTextContent('£19,950');
  });

  it('puts a field back to its starting value when emptied', async () => {
    await show({ legal_fees: 2500 });
    change('Solicitor and searches', '');
    expect(screen.getByLabelText('Solicitor and searches')).toHaveValue('1,800');
    await waitFor(() => expect(propertyApi.update).toHaveBeenCalledWith({ legal_fees: null }));
  });

  it('takes housing costs that stop off your usual spending', async () => {
    await show({ price: 200_000, current_home_monthly: 1000 });
    expect(screen.getByText(/^Your other spending/).closest('div')).toHaveTextContent('−£1,000');
  });

  it('shows what overpaying saves, and warns about paying past retirement', async () => {
    await show({ price: 200_000, overpayment_monthly: 200 });
    expect(screen.getByText(/Overpaying saves/)).toBeInTheDocument();
    expect(screen.getByText(/past your retirement age/)).toBeInTheDocument();
  });

  it('asks for pay when there is none', async () => {
    payApi.list.mockResolvedValue([]);
    await show();
    expect(tile('Comfortable price')).toHaveTextContent('Needs your pay');
    expect(screen.getByRole('link', { name: 'Add your pay on the Pay page' })).toHaveAttribute('href', '/pay');
    expect(screen.getByRole('heading', { name: 'A home at £250,000' })).toBeInTheDocument();
  });

  it('puts the saved values back when a save fails', async () => {
    await show({ price: 200_000 });
    propertyApi.update.mockRejectedValueOnce(new Error('no'));
    change('Price', '240000');
    expect(await screen.findByRole('alert')).toHaveTextContent('Couldn’t save that change');
    expect(screen.getByLabelText('Price')).toHaveValue('200,000');
  });

  it('still works when balances can’t be loaded', async () => {
    investmentsApi.summary.mockRejectedValue(new Error('no'));
    await show();
    expect(screen.getByRole('alert')).toHaveTextContent('some figures may be missing');
    expect(tile('Cash to use')).toHaveTextContent('£0');
  });

  it('resets only the side showing, after asking', async () => {
    await show({ price: 200_000, own_value: 300_000 });
    fireEvent.click(screen.getByRole('button', { name: 'Reset everything' }));
    expect(propertyApi.update).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Reset' }));
    await waitFor(() => expect(propertyApi.update).toHaveBeenCalledWith({ price: null }));
    expect(screen.queryByRole('heading', { name: 'A home at £200,000' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Reset everything' })).not.toBeInTheDocument();
  });

  it('shows and accepts commas, and says when a change is saved', async () => {
    await show({ price: 200_000 });
    expect(screen.getByLabelText('Price')).toHaveValue('200,000');
    expect(screen.queryByText('Saved')).not.toBeInTheDocument();
    change('Price', '1,240,000');
    await waitFor(() => expect(propertyApi.update).toHaveBeenCalledWith({ price: 1_240_000 }));
    expect(await screen.findByText('Saved')).toBeInTheDocument();
  });

  it('saves a home, compares them, and opens or removes one', async () => {
    const flat = {
      name: 'Flat', price: 150_000, nation: 'wales', furnishing: 0, council_tax_monthly: 100, utilities_monthly: 150,
      insurance_monthly: 20, service_charge_monthly: 80, maintenance_pct: 1,
    };
    await show({ price: 400_000, homes: [flat] });
    fireEvent.click(screen.getByRole('button', { name: '+ Save this home to compare' }));
    change('Name', 'flat');
    fireEvent.click(screen.getByRole('button', { name: 'Save home' }));
    expect(screen.getByRole('dialog')).toHaveTextContent('already saved a home with that name');
    change('Name', 'House');
    fireEvent.click(screen.getByRole('button', { name: 'Save home' }));
    await waitFor(() => expect(propertyApi.update).toHaveBeenCalledWith({
      homes: [flat, expect.objectContaining({ name: 'House', price: 400_000, nation: 'england' })],
      home_name: 'House',
      price: 400_000,
    }));

    const table = screen.getByRole('table', { name: 'Saved homes side by side' });
    const cells = (label) => within(within(table).getByRole('row', { name: new RegExp(`^${label}`) })).getAllByRole('cell').map(c => c.textContent);
    expect(cells('Price')).toEqual(['£150,000', '£400,000']);
    expect(cells('Verdict')).toEqual(['✓ Within reach', '✕ Out of reach']);

    fireEvent.click(screen.getByRole('button', { name: 'Open Flat' }));
    expect(screen.getByRole('heading', { name: 'A home at £150,000' })).toBeInTheDocument();
    expect(screen.getByLabelText('Where')).toHaveValue('wales');
    fireEvent.click(screen.getByRole('button', { name: 'Remove House' }));
    fireEvent.click(screen.getByRole('button', { name: 'Remove Flat' }));
    await waitFor(() => expect(propertyApi.update).toHaveBeenLastCalledWith({ homes: null, home_name: null }));
    expect(screen.queryByRole('heading', { name: 'Compare homes' })).not.toBeInTheDocument();
  });

  it('updates the saved home that is open', async () => {
    const flat = {
      name: 'Flat', price: 150_000, nation: 'england', furnishing: 0, council_tax_monthly: 100, utilities_monthly: 150,
      insurance_monthly: 20, service_charge_monthly: 80, maintenance_pct: 1,
    };
    await show({ homes: [flat, { ...flat, name: 'House' }, { ...flat, name: 'Barn' }] });
    expect(screen.queryByRole('button', { name: /^Update/ })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Open Flat' }));
    expect(screen.queryByRole('button', { name: /^Update/ })).not.toBeInTheDocument(); // nothing changed yet
    change('Price', '145,000');
    fireEvent.click(screen.getByRole('button', { name: 'Update Flat' })); // works with three saved
    await waitFor(() => expect(propertyApi.update).toHaveBeenLastCalledWith({
      homes: [{ ...flat, price: 145_000 }, expect.objectContaining({ name: 'House', price: 150_000 }), expect.objectContaining({ name: 'Barn' })],
    }));
    expect(screen.queryByRole('button', { name: /^Update/ })).not.toBeInTheDocument();
  });

  it('counts what you’d have from selling the home you own, only when moving', async () => {
    await show({ own_value: 300_000, own_owed: 200_000 });
    expect(screen.queryByLabelText('From selling your home')).not.toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('You’re'), { target: { value: 'mover' } });
    expect(screen.getByLabelText('From selling your home')).toHaveValue('94,000');
    expect(tile('Cash to use')).toHaveTextContent('£138,000'); // 44,000 + 94,000
    change('From selling your home', '80000');
    expect(tile('Cash to use')).toHaveTextContent('£124,000');
    expect(screen.getByText(/it would be £94,000/)).toBeInTheDocument();
  });

  it('points to the other side for the sale when it isn’t filled in', async () => {
    await show({ buyer: 'mover' });
    expect(screen.getByText(/Add your home’s value and mortgage/)).toBeInTheDocument();
    expect(tile('Cash to use')).toHaveTextContent('£44,000');
  });

  it('shows what could be reached later, at a saving you can change', async () => {
    await show();
    const row = (name) => within(screen.getByRole('table', { name: 'Prices you could reach' })).getByRole('row', { name });
    expect(row(/^In 1 year/)).toHaveTextContent('£50,000'); // 44,000 + 500 a month
    change('Saving a month', '1000');
    expect(row(/^In 1 year/)).toHaveTextContent('£56,000');
  });

  it('compares renting for the years you’d stay', async () => {
    await show({ price: 200_000 });
    expect(screen.getByText('Add a rent to compare.')).toBeInTheDocument();
    change('Rent a month', '1000');
    expect(screen.getByRole('table', { name: 'Cost of buying and renting by years stayed' })).toBeInTheDocument();
    expect(screen.getByText(/^Over 5 years/)).toHaveTextContent(/buying works out about £[\d]+,000 cheaper/);
    // Close enough that the guess decides it.
    expect(screen.getByText(/^This depends on your guess/)).toHaveTextContent('renting wins over 5 years if home values stay flat');
    change('Years you’d stay', '7');
    expect(screen.getByText(/^Over 7 years/)).toBeInTheDocument();
  });

  describe('for a home you own', () => {
    const own = { view: 'own', own_value: 300_000, own_owed: 200_000, own_rate_pct: 2, own_years_left: 25, own_deal_ends: '2028-09' };

    it('switches sides and remembers which', async () => {
      await show();
      fireEvent.click(screen.getByRole('button', { name: 'I own a home' }));
      expect(screen.getByRole('heading', { name: 'Your home and mortgage' })).toBeInTheDocument();
      expect(screen.queryByText('Comfortable price')).not.toBeInTheDocument();
      expect(tile('Mortgage a month')).toHaveTextContent('Needs what you owe');
      await waitFor(() => expect(propertyApi.update).toHaveBeenCalledWith({ view: 'own' }));
      expect(screen.queryByText('Saved')).not.toBeInTheDocument();
    });

    it('shows the mortgage now and on the next deal', async () => {
      await show(own);
      expect(tile('Your share')).toHaveTextContent('£100,00033.3% of a £300,000 home');
      expect(tile('Mortgage a month')).toHaveTextContent('£848');
      expect(tile('On your next deal')).toHaveTextContent(/\+£\d+ a month at 5.9%/);
      expect(screen.getByText(/^Your deal ends in 2 years \(September 2028\)/)).toHaveTextContent('more than now');
      // Housing (£1,200) is left out of the £2,000 spent, so the home isn't counted twice.
      expect(screen.getByText(/of other spending/)).toHaveTextContent('£3,100 take-home and £800 of other spending');
    });

    it('saves the deal’s month only once it is whole', async () => {
      await show(own);
      const month = screen.getByLabelText('Deal ends');
      fireEvent.change(month, { target: { value: '0002-08' } });
      fireEvent.blur(month);
      expect(propertyApi.update).not.toHaveBeenCalled();
      fireEvent.change(month, { target: { value: '2026-06' } });
      fireEvent.blur(month);
      await waitFor(() => expect(propertyApi.update).toHaveBeenCalledWith({ own_deal_ends: '2026-06' }));
      expect(screen.getByText(/^Your deal ended in June 2026/)).toBeInTheDocument();
    });

    it('hides the deal once the mortgage is paid off', async () => {
      await show({ view: 'own', own_value: 300_000, own_owed: 0 });
      expect(tile('Mortgage a month')).toHaveTextContent('Paid off');
      expect(tile('Home costs a month')).toHaveTextContent('£495');
      expect(screen.queryByRole('heading', { name: 'When your deal ends' })).not.toBeInTheDocument();
    });

    it('marks a job done and takes it off the money put by', async () => {
      const roof = { name: 'Roof', cost: 9000, due: '2031-05' };
      await show({ ...own, own_jobs_saved: 5000, own_jobs: [roof, { name: 'Boiler', cost: 3000, due: '2027-07' }] });
      fireEvent.click(screen.getByRole('button', { name: 'Mark Boiler as done' }));
      expect(screen.getByLabelText('Paid from the money put by (£)')).toHaveValue('3000');
      change('Paid from the money put by (£)', '');
      fireEvent.click(screen.getByRole('button', { name: 'Mark as done' }));
      expect(propertyApi.update).not.toHaveBeenCalled();
      change('Paid from the money put by (£)', '3,200');
      expect(screen.getByRole('dialog')).toHaveTextContent('leaves £1,800 of the £5,000 put by');
      fireEvent.click(screen.getByRole('button', { name: 'Mark as done' }));
      await waitFor(() => expect(propertyApi.update).toHaveBeenCalledWith({ own_jobs: [roof], own_jobs_saved: 1800 }));
      expect(screen.queryByText('Boiler')).not.toBeInTheDocument();
    });

    it('adds, edits and removes big jobs', async () => {
      await show(own);
      fireEvent.click(screen.getByRole('button', { name: '+ Add job' }));
      change('Job', 'Boiler');
      change('Cost today (£)', 'lots');
      change('Money needed by', '2027-07');
      fireEvent.click(screen.getByRole('button', { name: 'Add job' }));
      expect(screen.getByRole('dialog')).toHaveTextContent('Enter what it would cost');
      change('Cost today (£)', '£3,000');
      fireEvent.click(screen.getByRole('button', { name: 'Add job' }));
      await waitFor(() => expect(propertyApi.update).toHaveBeenCalledWith({ own_jobs: [{ name: 'Boiler', cost: 3000, due: '2027-07' }] }));
      expect(screen.getByText(/^Put by/, { selector: 'p' })).toHaveTextContent('£300 a month');

      fireEvent.click(screen.getByRole('button', { name: 'Edit Boiler' }));
      change('Cost today (£)', '4000');
      fireEvent.click(screen.getByRole('button', { name: 'Save' }));
      expect(screen.getByText(/^Put by/, { selector: 'p' })).toHaveTextContent('£400 a month');
      fireEvent.click(screen.getByRole('button', { name: 'Remove Boiler' }));
      await waitFor(() => expect(propertyApi.update).toHaveBeenLastCalledWith({ own_jobs: null }));
    });
  });
});
