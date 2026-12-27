import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import InvestmentsOverview from './InvestmentsOverview';
import { incomeApi, investmentsApi } from '../../../api/client';

vi.mock('../../../api/client', () => ({
  incomeApi: { get: vi.fn(), updateSettings: vi.fn() },
  investmentsApi: {
    summary: vi.fn(), transactions: vi.fn(), matchPreview: vi.fn(), createAccount: vi.fn(), updateAccount: vi.fn(), removeAccount: vi.fn(),
    saveBalances: vi.fn(), removeBalances: vi.fn(),
    createGroup: vi.fn(), updateGroup: vi.fn(), removeGroup: vi.fn(),
  },
}));
vi.mock('../../../components/ui/CategoryPicker/CategoryPicker', () => ({
  default: ({ value, onChange, ariaLabel }) => (
    <input aria-label={ariaLabel} value={value} onChange={e => onChange(e.target.value)} />
  ),
}));

const today = new Date(2026, 9, 5); // 5 October 2026
const categories = [{ id: 1, name: 'Savings', subcategories: [{ id: 2, name: 'Emergency Fund' }, { id: 3, name: 'Investments' }] }];

const ACCOUNTS = [
  { id: 1, name: 'Stocks ISA', provider: 'Vanguard', kind: 'investments', is_closed: false, balance: 12700, balance_date: '2026-09-30', change: 700, change_since: '2026-08-31' },
  { id: 2, name: 'Pension', provider: null, kind: 'investments', is_closed: false, balance: 8000, balance_date: '2026-08-31', change: null, change_since: null },
  { id: 3, name: 'Easy access', provider: 'Revolut', kind: 'savings', is_closed: false, balance: 9000, balance_date: '2026-08-31', change: null, change_since: null },
  { id: 4, name: 'Old ISA', provider: null, kind: 'investments', is_closed: true, balance: 0, balance_date: '2026-01-31', change: -500, change_since: '2025-12-31' },
];

const TRANSACTIONS = [
  { id: 13, date: '2026-09-20', description: 'Took some back', notes: null, amount: 200, is_income: true, account_name: 'Current Account', category_name: 'Emergency Fund', kind: 'saving' },
  { id: 12, date: '2026-09-15', description: 'Transfer to Savings', notes: 'Monthly', amount: 500, is_income: false, account_name: 'Current Account', category_name: 'Emergency Fund', kind: 'saving', transfer_to: 'Savings Account' },
  { id: 11, date: '2026-08-28', description: 'Investment Transfer', notes: null, amount: 300, is_income: false, account_name: 'Current Account', category_name: 'Investments', kind: 'investing' },
];

const summary = (over = {}) => ({
  accounts: ACCOUNTS,
  groups: [{ id: 7, name: 'Retirement', account_ids: [1, 2] }],
  investment_categories: [{ id: 3, name: 'Investments' }],
  savings_categories: [{ id: 2, name: 'Emergency Fund' }],
  categories_suggested: false,
  contributions: {
    start_month: '2026-04', end_month: '2026-09', months: 6,
    monthly_investing: 300, monthly_saving: 500, by_month: [],
  },
  history: [
    { date: '2026-08-31', investments: 20000, savings: 9000, total: 29000, entered: { 1: 12000, 2: 8000, 3: 9000 }, by_account: { 1: 12000, 2: 8000, 3: 9000, 4: 0 }, change: null, contributed: null, growth: null },
    { date: '2026-09-30', investments: 20700, savings: 9000, total: 29700, entered: { 1: 12700 }, by_account: { 1: 12700, 2: 8000, 3: 9000, 4: 0 }, change: 700, contributed: 300, growth: 400 },
  ],
  ...over,
});

// Transactions that average `invest` and `save` a month over the default 12 months.
const perMonth = (invest, save) => ({
  transactions: [
    { id: 91, date: '2026-09-01', description: 'Invested', notes: null, amount: invest * 12, is_income: false, account_name: 'Current Account', category_name: 'Investments', kind: 'investing' },
    { id: 92, date: '2026-09-02', description: 'Saved', notes: null, amount: save * 12, is_income: false, account_name: 'Current Account', category_name: 'Emergency Fund', kind: 'saving' },
  ],
  deposits: (invest + save) * 12, withdrawals: 0, count: 2,
});

const tile = (label) => screen.getByText(label, { selector: '.stat-tile__label' }).closest('.stat-tile');

describe('InvestmentsOverview', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    investmentsApi.summary.mockResolvedValue(summary());
    incomeApi.get.mockResolvedValue({ id: 1, annual_return_pct: 7, savings_interest_pct: 0, birth_date: null, retirement_age: 67 });
    incomeApi.updateSettings.mockImplementation(async (changes) => ({ id: 1, annual_return_pct: 7, savings_interest_pct: 0, retirement_age: 67, ...changes }));
    investmentsApi.saveBalances.mockResolvedValue([]);
    investmentsApi.removeBalances.mockResolvedValue();
    investmentsApi.createAccount.mockResolvedValue({});
    investmentsApi.matchPreview.mockResolvedValue({ count: 0, examples: [], taken: 0, taken_by: [] });
    investmentsApi.updateAccount.mockResolvedValue({});
    investmentsApi.removeAccount.mockResolvedValue();
    investmentsApi.createGroup.mockResolvedValue({});
    investmentsApi.transactions.mockResolvedValue({ transactions: TRANSACTIONS, deposits: 800, withdrawals: 200, count: 3 });
    investmentsApi.updateGroup.mockResolvedValue({});
    investmentsApi.removeGroup.mockResolvedValue();
  });

  it('shows the latest balances, the change and what you put away a month', async () => {
    investmentsApi.transactions.mockResolvedValue(perMonth(300, 500));
    render(<InvestmentsOverview today={today} categories={categories} />);
    await waitFor(() => expect(tile('Investments')).toHaveTextContent('£20,700'));
    expect(tile('Investments')).toHaveTextContent('▲ £700 since 31 Aug 2026');
    expect(tile('Cash savings')).toHaveTextContent('No change since 31 Aug 2026');
    expect(tile('Total')).toHaveTextContent('£29,700');
    await waitFor(() => expect(tile('Putting away a month')).toHaveTextContent('£800'));
    expect(tile('Putting away a month')).toHaveTextContent('(average over the last 12 months, after withdrawals)');
    expect(investmentsApi.summary).toHaveBeenCalledWith({ months: 12 });
  });

  it('splits the change over time into money put in and growth', async () => {
    render(<InvestmentsOverview today={today} categories={categories} />);
    const card = await screen.findByRole('region', { name: 'Balances over time' });
    await waitFor(() => expect(within(card).getByText(/Since 31 Aug 2026/)).toHaveTextContent(
      'Since 31 Aug 2026: +£700 in total, of which £300 was money you put in and +£400 was growth.',
    ));
    const row = within(card).getByRole('rowheader', { name: /30 Sept 2026/ }).closest('tr');
    expect(row).toHaveTextContent('£20,700£9,000£29,700+£700£300+£4001 of 4');
  });

  it('projects from the latest balances and the average monthly amounts', async () => {
    investmentsApi.transactions.mockResolvedValue(perMonth(300, 500));
    render(<InvestmentsOverview today={today} categories={categories} />);
    const card = await screen.findByRole('region', { name: 'Projections' });
    await waitFor(() => expect(within(card).getByLabelText('Invest a month')).toHaveValue('300'));
    expect(within(card).getByLabelText('Save a month')).toHaveValue('500');
    // After a year at 0% the savings are £9,000 + 12 × £500 = £15,000.
    const year1 = within(card).getByRole('rowheader', { name: '1 year' }).closest('tr');
    expect(year1).toHaveTextContent('£15,000');
    expect(within(card).getByText(/In 10 years you could have/)).toBeInTheDocument();
  });

  it('lets you try another monthly amount, and go back to your average', async () => {
    investmentsApi.transactions.mockResolvedValue(perMonth(300, 500));
    render(<InvestmentsOverview today={today} categories={categories} />);
    const card = await screen.findByRole('region', { name: 'Projections' });
    await waitFor(() => expect(within(card).getByLabelText('Save a month')).toHaveValue('500'));
    const save = within(card).getByLabelText('Save a month');
    fireEvent.change(save, { target: { value: '0' } });
    fireEvent.blur(save);
    const year1 = within(card).getByRole('rowheader', { name: '1 year' }).closest('tr');
    expect(year1.children[2]).toHaveTextContent('£9,000');
    fireEvent.click(within(card).getByRole('button', { name: 'Use your average (£500)' }));
    expect(within(card).getByLabelText('Save a month')).toHaveValue('500');
    expect(incomeApi.updateSettings).not.toHaveBeenCalled();
  });

  it('saves the expected return and changes the years ahead', async () => {
    render(<InvestmentsOverview today={today} categories={categories} />);
    const card = await screen.findByRole('region', { name: 'Projections' });
    const ret = within(card).getByLabelText('Investment return a year');
    fireEvent.change(ret, { target: { value: '5' } });
    fireEvent.blur(ret);
    await waitFor(() => expect(incomeApi.updateSettings).toHaveBeenCalledWith({ annual_return_pct: 5 }));
    fireEvent.click(within(card).getByRole('button', { name: '20 years' }));
    expect(within(card).getByRole('rowheader', { name: '20 years' })).toBeInTheDocument();
    expect(within(card).getByText(/In 20 years you could have/)).toBeInTheDocument();
  });

  it('offers years until retirement when a date of birth is set', async () => {
    incomeApi.get.mockResolvedValue({ id: 1, annual_return_pct: 7, savings_interest_pct: 0, birth_date: '1994-05-12', retirement_age: 67 });
    render(<InvestmentsOverview today={today} categories={categories} />);
    expect(await screen.findByRole('button', { name: /Until you retire/ })).toBeInTheDocument();
  });

  it('shows suggested categories open, and saves them', async () => {
    investmentsApi.summary.mockResolvedValue(summary({ categories_suggested: true }));
    render(<InvestmentsOverview today={today} categories={categories} />);
    const card = await screen.findByRole('region', { name: 'Deposits & Withdrawals' });
    expect(within(card).getByText(/Suggested from your categories/)).toBeInTheDocument();
    expect(within(card).getByLabelText('Categories that count as investing')).toHaveValue('3');
    fireEvent.click(within(card).getByRole('button', { name: 'Use these' }));
    await waitFor(() => expect(incomeApi.updateSettings).toHaveBeenCalledWith({
      investment_category_ids: [3], savings_category_ids: [2],
    }));
    expect(investmentsApi.summary).toHaveBeenCalledTimes(2);
  });

  it('averages what you put in a month over the chosen period, after withdrawals', async () => {
    render(<InvestmentsOverview today={today} categories={categories} />);
    const card = await screen.findByRole('region', { name: 'Deposits & Withdrawals' });
    // Over 12 months: £300 invested, and £500 saved less £200 taken back out.
    const averages = within(card).getByRole('group', { name: 'Average a month' });
    await waitFor(() => expect(averages).toHaveTextContent('Investing£25 a monthSaving£25 a month'));
    expect(within(card).getByText(/Average put in each month over the last 12 months, after withdrawals/)).toBeInTheDocument();

    fireEvent.change(within(card).getByLabelText('Period'), { target: { value: '6' } });
    await waitFor(() => expect(averages).toHaveTextContent('Investing£50 a monthSaving£50 a month'));
    expect(tile('Putting away a month')).toHaveTextContent('£100');
    expect(within(screen.getByRole('region', { name: 'Projections' })).getByLabelText('Invest a month')).toHaveValue('50');
    expect(screen.getAllByText('Your average over the last 6 months')).toHaveLength(2); // under Invest and Save a month
  });

  it('lists each account with its balance, and totals them by type', async () => {
    render(<InvestmentsOverview today={today} categories={categories} />);
    const card = await screen.findByRole('region', { name: 'Your accounts' });
    const row = (name) => within(card).getByRole('rowheader', { name: new RegExp(name) }).closest('tr');
    await waitFor(() => expect(row('Stocks ISA')).toHaveTextContent('Vanguard'));
    expect(row('Stocks ISA')).toHaveTextContent('Investments£12,70030 Sept 2026▲ +£700');
    expect(row('Easy access')).toHaveTextContent('Cash savings£9,000');
    expect(row('Old ISA')).toHaveTextContent('Closed');
    expect(row('^Investments$')).toHaveTextContent('£20,700');
    expect(row('^Cash savings$')).toHaveTextContent('£9,000');
    expect(row('^Total$')).toHaveTextContent('£29,700');
  });

  it('adds an account, refusing a name already used', async () => {
    render(<InvestmentsOverview today={today} categories={categories} />);
    fireEvent.click(await screen.findByRole('button', { name: '+ Add account' }));
    const dialog = screen.getByRole('dialog', { name: 'Add an account' });
    fireEvent.change(within(dialog).getByLabelText('Name'), { target: { value: 'pension' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Add account' }));
    expect(within(dialog).getByRole('alert')).toHaveTextContent('You already have an account called pension.');
    fireEvent.change(within(dialog).getByLabelText('Name'), { target: { value: ' Cash ISA ' } });
    fireEvent.change(within(dialog).getByLabelText('Provider (optional)'), { target: { value: 'Marcus' } });
    fireEvent.change(within(dialog).getByLabelText('Type'), { target: { value: 'savings' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Add account' }));
    await waitFor(() => expect(investmentsApi.createAccount).toHaveBeenCalledWith({ name: 'Cash ISA', provider: 'Marcus', kind: 'savings', match_terms: [], group_ids: [] }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });

  it('edits and closes an account, and deletes one after confirming', async () => {
    render(<InvestmentsOverview today={today} categories={categories} />);
    fireEvent.click(await screen.findByRole('button', { name: 'Edit Pension' }));
    const dialog = screen.getByRole('dialog', { name: 'Edit Pension' });
    fireEvent.click(within(dialog).getByLabelText(/Closed/));
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(investmentsApi.updateAccount).toHaveBeenCalledWith(2, {
      name: 'Pension', provider: null, kind: 'investments', match_terms: [], group_ids: [7], is_closed: true,
    }));

    fireEvent.click(screen.getByRole('button', { name: 'Delete Easy access' }));
    expect(screen.getByText(/every balance saved for it will be deleted/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Delete' }));
    await waitFor(() => expect(investmentsApi.removeAccount).toHaveBeenCalledWith(3));
  });

  it('updates every open account’s balance on a date, starting from their latest balances', async () => {
    render(<InvestmentsOverview today={today} categories={categories} adding />);
    const dialog = await screen.findByRole('dialog', { name: 'Update balances' });
    expect(within(dialog).getByLabelText('Date')).toHaveValue('2026-10-05');
    expect(within(dialog).queryByLabelText(/Old ISA/)).not.toBeInTheDocument(); // closed
    expect(within(dialog).getByLabelText(/Stocks ISA/)).toHaveValue('12700');
    expect(within(dialog).getByText('Total entered').nextSibling).toHaveTextContent('£29,700.00');
    fireEvent.change(within(dialog).getByLabelText(/Stocks ISA/), { target: { value: '£13,050' } });
    fireEvent.change(within(dialog).getByLabelText(/Pension/), { target: { value: '' } }); // not checked
    expect(within(dialog).getByText('Total entered').nextSibling).toHaveTextContent('£22,050.00');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save balances' }));
    await waitFor(() => expect(investmentsApi.saveBalances).toHaveBeenCalledWith('2026-10-05', [
      { account_id: 1, balance: 13050 },
      { account_id: 3, balance: 9000 },
    ]));
  });

  it('refuses a date already saved and an amount that isn’t one', async () => {
    render(<InvestmentsOverview today={today} categories={categories} adding />);
    const dialog = await screen.findByRole('dialog', { name: 'Update balances' });
    fireEvent.change(within(dialog).getByLabelText(/Pension/), { target: { value: 'lots' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save balances' }));
    expect(within(dialog).getByRole('alert')).toHaveTextContent('Pension: enter an amount');
    fireEvent.change(within(dialog).getByLabelText('Date'), { target: { value: '2026-09-30' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save balances' }));
    expect(within(dialog).getByRole('alert')).toHaveTextContent('You already have balances for 30 Sept 2026');
    expect(investmentsApi.saveBalances).not.toHaveBeenCalled();
  });

  it('edits the balances entered on a date, clearing one, and removes a date after confirming', async () => {
    render(<InvestmentsOverview today={today} categories={categories} />);
    fireEvent.click(await screen.findByRole('button', { name: 'Edit balances on 31 Aug 2026' }));
    const dialog = screen.getByRole('dialog', { name: 'Balances on 31 Aug 2026' });
    expect(within(dialog).getByLabelText('Date')).toBeDisabled();
    expect(within(dialog).getByLabelText(/Pension/)).toHaveValue('8000');
    fireEvent.change(within(dialog).getByLabelText(/Pension/), { target: { value: '' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(investmentsApi.saveBalances).toHaveBeenCalledWith('2026-08-31', [
      { account_id: 1, balance: 12000 },
      { account_id: 2, balance: null },
      { account_id: 3, balance: 9000 },
    ]));

    fireEvent.click(screen.getByRole('button', { name: 'Remove balances on 31 Aug 2026' }));
    fireEvent.click(screen.getByRole('button', { name: 'Remove' }));
    await waitFor(() => expect(investmentsApi.removeBalances).toHaveBeenCalledWith('2026-08-31'));
  });

  it('asks you to add an account first when there are none', async () => {
    investmentsApi.summary.mockResolvedValue(summary({ accounts: [], groups: [], history: [] }));
    render(<InvestmentsOverview today={today} categories={categories} adding />);
    expect(await screen.findByRole('dialog', { name: 'Add an account' })).toBeInTheDocument();
    expect(screen.getByText(/No accounts yet/)).toBeInTheDocument();
    expect(screen.getByText(/No balances saved yet/)).toBeInTheDocument();
    expect(screen.getByText(/Starting from £0/)).toBeInTheDocument();
  });

  it('shows balances over time by account, greying balances carried forward', async () => {
    render(<InvestmentsOverview today={today} categories={categories} />);
    const card = await screen.findByRole('region', { name: 'Balances over time' });
    await waitFor(() => expect(within(card).getByRole('button', { name: 'Account' })).toBeInTheDocument());
    fireEvent.click(within(card).getByRole('button', { name: 'Account' }));
    expect(within(card).getByRole('button', { name: 'Account' })).toHaveAttribute('aria-pressed', 'true');
    const header = within(card).getAllByRole('row')[0];
    expect(header).toHaveTextContent('DateStocks ISAPensionEasy accessOld ISATotal');
    const row = within(card).getByRole('rowheader', { name: '30 Sept 2026' }).closest('tr');
    expect(row).toHaveTextContent('£12,700+£700 growth£8,000£9,000£0£29,700');
    expect(row.children[1]).not.toHaveClass('inv-carried'); // entered that day
    expect(row.children[2]).toHaveClass('inv-carried');     // pension carried forward
  });

  it('shows balances over time by group, as lines that needn’t add up', async () => {
    render(<InvestmentsOverview today={today} categories={categories} />);
    const card = await screen.findByRole('region', { name: 'Balances over time' });
    await waitFor(() => expect(within(card).getByRole('button', { name: 'Group' })).toBeEnabled());
    fireEvent.click(within(card).getByRole('button', { name: 'Group' }));
    expect(within(card).getByText(/needn’t add up to your total/)).toBeInTheDocument();
    const row = within(card).getByRole('rowheader', { name: '30 Sept 2026' }).closest('tr');
    expect(row).toHaveTextContent('£20,700+£700 growth£29,700'); // Retirement = ISA + pension; then total
  });

  it('can’t show by group without any groups', async () => {
    investmentsApi.summary.mockResolvedValue(summary({ groups: [] }));
    render(<InvestmentsOverview today={today} categories={categories} />);
    const card = await screen.findByRole('region', { name: 'Balances over time' });
    await waitFor(() => expect(within(card).getByRole('button', { name: 'Group' })).toBeDisabled());
    expect(screen.queryByRole('group', { name: 'List accounts' })).not.toBeInTheDocument();
  });

  it('totals each group from its accounts, with the change since the date before', async () => {
    render(<InvestmentsOverview today={today} categories={categories} />);
    const group = await screen.findByRole('rowgroup', { name: 'Retirement' });
    const head = within(group).getAllByRole('row')[0];
    expect(head).toHaveTextContent(/^Retirement✏️£20,700/);
    expect(within(head).getByTitle('Since 31 Aug 2026')).toHaveTextContent('+£700');
    expect(within(group).getAllByRole('rowheader').slice(1).map(h => h.textContent)).toEqual(['Stocks ISAVanguard', 'Pension']);
    expect(screen.queryByRole('heading', { name: 'Groups' })).not.toBeInTheDocument();
  });

  it('makes a group from the accounts you tick, refusing an empty or repeated one', async () => {
    render(<InvestmentsOverview today={today} categories={categories} />);
    fireEvent.click(await screen.findByRole('button', { name: '+ New group' }));
    const dialog = screen.getByRole('dialog', { name: 'New group' });
    fireEvent.change(within(dialog).getByLabelText('Name'), { target: { value: 'retirement' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Make group' }));
    expect(within(dialog).getByRole('alert')).toHaveTextContent('You already have a group called retirement.');
    fireEvent.change(within(dialog).getByLabelText('Name'), { target: { value: 'Easy to reach' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Make group' }));
    expect(within(dialog).getByRole('alert')).toHaveTextContent('Tick at least one account.');
    fireEvent.click(within(dialog).getByLabelText(/Easy access/));
    fireEvent.click(within(dialog).getByLabelText(/Stocks ISA/));
    expect(within(dialog).getByText('Group total').nextSibling).toHaveTextContent('£21,700');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Make group' }));
    await waitFor(() => expect(investmentsApi.createGroup).toHaveBeenCalledWith({ name: 'Easy to reach', account_ids: [1, 3] }));
  });

  it('edits a group’s accounts, and deletes a group after confirming', async () => {
    render(<InvestmentsOverview today={today} categories={categories} />);
    fireEvent.click(await screen.findByRole('button', { name: 'Edit group Retirement' }));
    const dialog = screen.getByRole('dialog', { name: 'Edit Retirement' });
    expect(within(dialog).getByLabelText(/Pension/)).toBeChecked();
    fireEvent.click(within(dialog).getByLabelText(/Stocks ISA/)); // untick
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(investmentsApi.updateGroup).toHaveBeenCalledWith(7, { name: 'Retirement', account_ids: [2] }));

    fireEvent.click(screen.getByRole('button', { name: 'Delete group Retirement' }));
    expect(screen.getByText(/its accounts and their balances are kept/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Delete' }));
    await waitFor(() => expect(investmentsApi.removeGroup).toHaveBeenCalledWith(7));
  });

  it('lists pension taken from pay with the deposits, linked to the pension', async () => {
    investmentsApi.transactions.mockResolvedValue({ transactions: [...TRANSACTIONS, {
      source: 'payslip', id: 11, date: '2026-08-28', description: 'Pension from pay - Made Up Ltd',
      notes: '£180.00 from you, £108.00 from your employer', amount: 288, is_income: false, account_name: null,
      category_name: null, kind: 'investing', linked_account_id: 2, linked_account_name: 'Pension',
    }] });
    render(<InvestmentsOverview today={today} />);
    const table = await screen.findByRole('table', { name: 'Deposits and withdrawals' });
    const row = (await within(table).findByText(/Pension from pay/)).closest('tr');
    expect(row).toHaveTextContent('From your pay');
    expect(row).toHaveTextContent('£288.00');
    expect(within(row).queryByRole('button')).not.toBeInTheDocument(); // already linked
    expect(within(screen.getByLabelText('Linked to')).getByRole('option', { name: 'Pension' })).toBeInTheDocument();
  });

  it('lists deposits and withdrawals in the investing and saving categories, with totals', async () => {
    render(<InvestmentsOverview today={today} categories={categories} />);
    const card = await screen.findByRole('region', { name: 'Deposits & Withdrawals' });
    await waitFor(() => expect(within(card).getByRole('rowheader', { name: 'Took some back' })).toBeInTheDocument());
    // Last 12 months ending with the latest month of transactions (September 2026).
    expect(investmentsApi.transactions).toHaveBeenCalledWith({ start_date: '2025-10-01', end_date: '2026-09-30' });
    expect(within(card).getByLabelText('Totals')).toHaveTextContent('Deposits£800.00Withdrawals£200.00Net put in+£600.00Transactions3');
    const row = within(card).getByRole('rowheader', { name: /Transfer to Savings/ }).closest('tr');
    expect(row).toHaveTextContent('15 Sept 2026Transfer to SavingsMonthlyCurrent Account→ Savings AccountEmergency Fund£500.00');
    expect(within(card).getByRole('rowheader', { name: 'Took some back' }).closest('tr').lastChild).toHaveTextContent('£200.00');
  });

  it('shows only investing or saving, and changes the period', async () => {
    render(<InvestmentsOverview today={today} categories={categories} />);
    const card = await screen.findByRole('region', { name: 'Deposits & Withdrawals' });
    await waitFor(() => expect(within(card).getAllByRole('row')).toHaveLength(4));
    fireEvent.click(within(card).getByRole('button', { name: /^Investing/ }));
    expect(within(card).getByRole('button', { name: /^Investing/ })).toHaveAttribute('aria-pressed', 'true');
    expect(within(card).getAllByRole('row')).toHaveLength(2);
    expect(within(card).getByLabelText('Totals')).toHaveTextContent('Deposits£300.00Withdrawals£0.00Net put in+£300.00Transactions1');
    fireEvent.change(within(card).getByLabelText('Period'), { target: { value: 'all' } });
    await waitFor(() => expect(investmentsApi.transactions).toHaveBeenLastCalledWith({}));
  });

  it('opens the shown categories and period in Transactions', async () => {
    const onOpenTransactions = vi.fn();
    render(<InvestmentsOverview today={today} categories={categories} onOpenTransactions={onOpenTransactions} />);
    const card = await screen.findByRole('region', { name: 'Deposits & Withdrawals' });
    fireEvent.click(within(card).getByRole('button', { name: /^Saving/ }));
    fireEvent.click(within(card).getByRole('button', { name: 'See in Transactions →' }));
    expect(onOpenTransactions).toHaveBeenCalledWith({ category: 'Emergency Fund', start_date: '2025-10-01', end_date: '2026-09-30' });
  });

  it('lists accounts under their groups with a subtotal, or all at once', async () => {
    investmentsApi.summary.mockResolvedValue(summary({
      groups: [{ id: 7, name: 'Retirement', account_ids: [1, 2] }, { id: 8, name: 'Quick', account_ids: [1, 3] }],
    }));
    render(<InvestmentsOverview today={today} categories={categories} />);
    const card = await screen.findByRole('region', { name: 'Your accounts' });
    const quick = within(card).getByRole('rowgroup', { name: 'Quick' });
    const retirement = within(card).getByRole('rowgroup', { name: 'Retirement' });
    const rest = within(card).getByRole('rowgroup', { name: 'Not in a group' });
    expect(within(retirement).getAllByRole('row')[0]).toHaveTextContent(/^Retirement✏️£20,700/);
    expect(within(retirement).getAllByRole('rowheader').slice(1).map(h => h.textContent)).toEqual([
      'Stocks ISAVanguardAlso in Quick', 'Pension',
    ]);
    expect(within(quick).getAllByRole('rowheader').slice(1).map(h => h.textContent)).toEqual([
      'Stocks ISAVanguardAlso in Retirement', 'Easy accessRevolut',
    ]);
    expect(within(rest).getAllByRole('rowheader').slice(1).map(h => h.textContent)).toEqual(['Old ISAClosed']);
    expect(within(card).getByText(/listed under each; the totals count it once/)).toBeInTheDocument();
    expect(within(card).getByRole('row', { name: /^Total/ })).toHaveTextContent('£29,700');

    fireEvent.click(within(card).getByRole('button', { name: 'By type' }));
    expect(within(card).queryByRole('rowgroup', { name: 'Quick' })).not.toBeInTheDocument();
    expect(within(card).getAllByRole('button', { name: 'Edit Stocks ISA' })).toHaveLength(1);
  });

  it('splits accounts into investments and cash savings', async () => {
    investmentsApi.summary.mockResolvedValue(summary({ groups: [] }));
    render(<InvestmentsOverview today={today} categories={categories} />);
    const card = await screen.findByRole('region', { name: 'Your accounts' });
    // No groups yet, so there's nothing to switch between.
    expect(within(card).queryByRole('group', { name: 'List accounts' })).not.toBeInTheDocument();
    const investments = await within(card).findByRole('rowgroup', { name: 'Investments' });
    const savings = within(card).getByRole('rowgroup', { name: 'Cash savings' });
    expect(within(investments).getAllByRole('row')[0]).toHaveTextContent(/^Investments£20,700/);
    expect(within(investments).getAllByRole('rowheader').slice(1).map(h => h.textContent)).toEqual([
      'Stocks ISAVanguard', 'Pension', 'Old ISAClosed',
    ]);
    expect(within(savings).getAllByRole('row')[0]).toHaveTextContent(/^Cash savings£9,000/);
    expect(within(savings).getAllByRole('rowheader').slice(1).map(h => h.textContent)).toEqual(['Easy accessRevolut']);
    expect(within(card).queryByRole('button', { name: /Rename group/ })).not.toBeInTheDocument();
    expect(within(card).getByRole('row', { name: /^Total/ })).toHaveTextContent('£29,700');
  });

  it('renames a group in place with the pencil, refusing an empty or repeated name', async () => {
    investmentsApi.summary.mockResolvedValue(summary({
      groups: [{ id: 7, name: 'Retirement', account_ids: [1, 2] }, { id: 8, name: 'Quick', account_ids: [3] }],
    }));
    render(<InvestmentsOverview today={today} categories={categories} />);
    fireEvent.click(await screen.findByRole('button', { name: 'Rename group Retirement' }));
    const input = screen.getByRole('textbox', { name: 'New name for Retirement' });
    expect(input).toHaveValue('Retirement');
    expect(input).toHaveFocus();

    fireEvent.change(input, { target: { value: '  ' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save name' }));
    expect(screen.getByRole('alert')).toHaveTextContent('Give the group a name.');
    fireEvent.change(input, { target: { value: 'quick' } });
    fireEvent.submit(input.closest('form'));
    expect(screen.getByRole('alert')).toHaveTextContent('You already have a group called quick.');
    expect(investmentsApi.updateGroup).not.toHaveBeenCalled();

    fireEvent.keyDown(input, { key: 'Escape' });
    expect(screen.queryByRole('textbox', { name: 'New name for Retirement' })).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Rename group Retirement' }));
    fireEvent.change(screen.getByRole('textbox', { name: 'New name for Retirement' }), { target: { value: ' Pension pot ' } });
    fireEvent.submit(screen.getByRole('textbox', { name: 'New name for Retirement' }).closest('form'));
    await waitFor(() => expect(investmentsApi.updateGroup).toHaveBeenCalledWith(7, { name: 'Pension pot' }));
  });

  it('links transactions to an account by the words you give it, showing what they match', async () => {
    investmentsApi.matchPreview.mockResolvedValue({
      count: 9, taken: 2, taken_by: ['SIPP'],
      examples: [{ date: '2026-09-29', description: 'VANGUARD ISA DD', amount: 300, is_income: false }],
    });
    render(<InvestmentsOverview today={today} categories={categories} />);
    fireEvent.click(await screen.findByRole('button', { name: 'Edit Stocks ISA' }));
    const dialog = screen.getByRole('dialog', { name: 'Edit Stocks ISA' });
    const input = within(dialog).getByLabelText('Transactions mentioning (optional)');

    fireEvent.change(input, { target: { value: 'vg' } });
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(within(dialog).getByRole('alert')).toHaveTextContent('Use at least 3 characters');
    fireEvent.change(input, { target: { value: '  VANGUARD  ' } });
    fireEvent.keyDown(input, { key: 'Enter' });
    fireEvent.change(input, { target: { value: 'vanguard' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Add' }));
    expect(within(dialog).getByRole('alert')).toHaveTextContent('“vanguard” is already there.');
    fireEvent.change(input, { target: { value: 'VG ISA' } });
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(within(within(dialog).getByRole('list', { name: 'Words to look for' })).getAllByRole('listitem').map(li => li.firstChild.textContent))
      .toEqual(['VANGUARD', 'VG ISA']);

    expect(await within(dialog).findByText('Links 9 transactions, the latest:')).toBeInTheDocument();
    expect(investmentsApi.matchPreview).toHaveBeenLastCalledWith(['VANGUARD', 'VG ISA'], 1);
    expect(within(dialog).getByText('VANGUARD ISA DD')).toBeInTheDocument();
    expect(within(dialog).getByText(/2 more mention these but go to SIPP/)).toBeInTheDocument();

    fireEvent.click(within(dialog).getByRole('button', { name: 'Remove VG ISA' }));
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(investmentsApi.updateAccount).toHaveBeenCalledWith(1, expect.objectContaining({ match_terms: ['VANGUARD'] })));
  });

  it('shows which account each deposit is linked to, and filters by account', async () => {
    investmentsApi.summary.mockResolvedValue(summary({
      accounts: ACCOUNTS.map(a => (a.id === 3 ? { ...a, match_terms: ['Savings'] } : a)),
    }));
    investmentsApi.transactions.mockResolvedValue({
      transactions: TRANSACTIONS.map(t => (t.id === 12 ? { ...t, linked_account_id: 3, linked_account_name: 'Easy access' } : t)),
      deposits: 800, withdrawals: 200, count: 3,
    });
    render(<InvestmentsOverview today={today} categories={categories} />);
    const card = await screen.findByRole('region', { name: 'Deposits & Withdrawals' });
    await waitFor(() => expect(within(card).getByRole('columnheader', { name: 'Linked to' })).toBeInTheDocument());
    expect(within(card).getByRole('rowheader', { name: /Transfer to Savings/ }).closest('tr')).toHaveTextContent('Easy access');
    expect(within(card).getByRole('rowheader', { name: 'Investment Transfer' }).closest('tr')).toHaveTextContent('Not linked');

    fireEvent.change(within(card).getByLabelText('Linked to'), { target: { value: '3' } });
    expect(within(within(card).getByRole('table', { name: 'Deposits and withdrawals' })).getAllByRole('row')).toHaveLength(2);
    fireEvent.change(within(card).getByLabelText('Linked to'), { target: { value: 'all' } });
    fireEvent.click(within(within(card).getByLabelText('Totals')).getByRole('button', { name: '2' }));
    expect(within(card).getByLabelText('Linked to')).toHaveValue('none');
    expect(within(within(card).getByRole('table', { name: 'Deposits and withdrawals' })).getAllByRole('row')).toHaveLength(3);
  });

  it('hides the linked column until an account has words', async () => {
    render(<InvestmentsOverview today={today} categories={categories} />);
    const card = await screen.findByRole('region', { name: 'Deposits & Withdrawals' });
    await waitFor(() => expect(within(card).getAllByRole('row').length).toBeGreaterThan(1));
    expect(within(card).queryByRole('columnheader', { name: 'Linked to' })).not.toBeInTheDocument();
    expect(within(card).queryByLabelText('Linked to')).not.toBeInTheDocument();
  });

  it('splits each account’s change into money put in and growth', async () => {
    investmentsApi.summary.mockResolvedValue(summary({
      history: summary().history.map((p, i) => (i === 1 ? { ...p, contributed_by_account: { 1: 300 } } : p)),
    }));
    render(<InvestmentsOverview today={today} categories={categories} />);
    const card = await screen.findByRole('region', { name: 'Balances over time' });
    fireEvent.click(within(card).getByRole('button', { name: 'Account' }));
    const row = within(card).getByRole('rowheader', { name: '30 Sept 2026' }).closest('tr');
    expect(row.querySelectorAll('td')[0]).toHaveTextContent('£12,700+£300 in · +£400 growth');
    expect(row.querySelectorAll('td')[1]).toHaveTextContent(/^£8,000$/);
  });

  it('puts a new account in the groups you tick', async () => {
    investmentsApi.summary.mockResolvedValue(summary({
      groups: [{ id: 7, name: 'Retirement', account_ids: [1, 2] }, { id: 8, name: 'Quick', account_ids: [3] }],
    }));
    render(<InvestmentsOverview today={today} categories={categories} />);
    fireEvent.click(await screen.findByRole('button', { name: '+ Add account' }));
    const dialog = screen.getByRole('dialog', { name: 'Add an account' });
    const picker = within(dialog).getByRole('group', { name: 'Groups (optional)' });
    expect(within(picker).getAllByRole('checkbox').map(c => c.checked)).toEqual([false, false]);
    fireEvent.change(within(dialog).getByLabelText('Name'), { target: { value: 'SIPP' } });
    fireEvent.click(within(picker).getByLabelText('Retirement'));
    fireEvent.click(within(dialog).getByRole('button', { name: 'Add account' }));
    await waitFor(() => expect(investmentsApi.createAccount).toHaveBeenCalledWith(expect.objectContaining({ name: 'SIPP', group_ids: [7] })));
  });

  it('shows and changes the groups of an account you edit', async () => {
    investmentsApi.summary.mockResolvedValue(summary({
      groups: [{ id: 7, name: 'Retirement', account_ids: [1, 2] }, { id: 8, name: 'Quick', account_ids: [3] }],
    }));
    render(<InvestmentsOverview today={today} categories={categories} />);
    fireEvent.click((await screen.findAllByRole('button', { name: 'Edit Pension' }))[0]);
    const dialog = screen.getByRole('dialog', { name: 'Edit Pension' });
    const picker = within(dialog).getByRole('group', { name: 'Groups (optional)' });
    expect(within(picker).getByLabelText('Retirement')).toBeChecked();
    expect(within(picker).getByLabelText('Quick')).not.toBeChecked();
    fireEvent.click(within(picker).getByLabelText('Retirement'));
    fireEvent.click(within(picker).getByLabelText('Quick'));
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(investmentsApi.updateAccount).toHaveBeenCalledWith(2, expect.objectContaining({ group_ids: [8] })));
  });

  it('doesn’t offer groups before you have any', async () => {
    investmentsApi.summary.mockResolvedValue(summary({ groups: [] }));
    render(<InvestmentsOverview today={today} categories={categories} />);
    fireEvent.click(await screen.findByRole('button', { name: '+ Add account' }));
    const dialog = screen.getByRole('dialog', { name: 'Add an account' });
    expect(within(dialog).queryByRole('group', { name: 'Groups (optional)' })).not.toBeInTheDocument();
    fireEvent.change(within(dialog).getByLabelText('Name'), { target: { value: 'SIPP' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Add account' }));
    await waitFor(() => expect(investmentsApi.createAccount).toHaveBeenCalledWith({ name: 'SIPP', provider: null, kind: 'investments', match_terms: [] }));
  });

  it('totals deposits and withdrawals by account and by group, and lists one on click', async () => {
    investmentsApi.summary.mockResolvedValue(summary({
      accounts: ACCOUNTS.map(a => (a.id === 1 ? { ...a, match_terms: ['Investment'] } : a.id === 3 ? { ...a, match_terms: ['Savings'] } : a)),
      groups: [{ id: 7, name: 'Retirement', account_ids: [1, 2] }, { id: 8, name: 'Quick', account_ids: [1, 3] }],
    }));
    investmentsApi.transactions.mockResolvedValue({
      transactions: TRANSACTIONS.map(t => (
        t.id === 11 ? { ...t, linked_account_id: 1, linked_account_name: 'Stocks ISA' }
          : t.id === 12 ? { ...t, linked_account_id: 3, linked_account_name: 'Easy access' } : t)),
      deposits: 800, withdrawals: 200, count: 3,
    });
    render(<InvestmentsOverview today={today} categories={categories} />);
    const card = await screen.findByRole('region', { name: 'Deposits & Withdrawals' });
    const byAccount = await within(card).findByRole('table', { name: 'Totals by account' });
    const rows = within(byAccount).getAllByRole('row').slice(1).map(r => r.textContent);
    expect(rows).toEqual([
      'Stocks ISA£300.00£0.00+£300.001',
      'Easy access£500.00£0.00+£500.001',
      'Not linked£0.00£200.00−£200.001',
    ]);

    fireEvent.click(within(card).getByRole('button', { name: 'By group' }));
    const byGroup = within(card).getByRole('table', { name: 'Totals by group' });
    expect(within(byGroup).getAllByRole('row').slice(1).map(r => r.textContent)).toEqual([
      'Retirement£300.00£0.00+£300.001',
      'Quick£800.00£0.00+£800.002',
    ]);
    fireEvent.click(within(byGroup).getByRole('button', { name: 'Quick' }));
    expect(within(card).getByLabelText('Linked to')).toHaveValue('g:8');
    expect(within(card).getByLabelText('Totals')).toHaveTextContent('Deposits£800.00Withdrawals£0.00Net put in+£800.00Transactions2');
    fireEvent.click(within(byGroup).getByRole('button', { name: 'Quick' }));
    expect(within(card).getByLabelText('Linked to')).toHaveValue('all');
  });

  it('says when the balances are out of date, and opens Update balances from there', async () => {
    render(<InvestmentsOverview today={new Date(2026, 11, 17)} categories={categories} />);
    const notice = await screen.findByRole('status');
    expect(notice).toHaveTextContent('Your balances were last updated on 30 Sept 2026, 11 weeks ago');
    fireEvent.click(within(notice).getByRole('button', { name: 'Update balances now' }));
    expect(await screen.findByRole('dialog', { name: 'Update balances' })).toBeInTheDocument();
  });

  it('marks accounts not updated for over a month, and has no second Update balances button', async () => {
    investmentsApi.summary.mockResolvedValue(summary({ groups: [] }));
    render(<InvestmentsOverview today={today} categories={categories} />);
    const card = await screen.findByRole('region', { name: 'Your accounts' });
    await within(card).findByRole('rowgroup', { name: 'Investments' });
    expect(screen.queryByText(/were last updated on/)).not.toBeInTheDocument();
    const dateOf = name => within(card).getByRole('rowheader', { name: new RegExp(`^${name}`) }).closest('tr').children[3];
    expect(dateOf('Pension').querySelector('.inv-stale')).toHaveTextContent('31 Aug 20265 weeks ago');
    expect(dateOf('Stocks ISA').querySelector('.inv-stale')).toBeNull();
    expect(dateOf('Old ISA').querySelector('.inv-stale')).toBeNull(); // closed, so never asked for
    expect(within(card).queryByRole('button', { name: /Update balances/ })).not.toBeInTheDocument();
  });

  it('links to each section, and shows the total’s change split into money put in and growth', async () => {
    render(<InvestmentsOverview today={today} categories={categories} />);
    const nav = await screen.findByRole('navigation', { name: 'Sections on this page' });
    expect(within(nav).getAllByRole('link').map(l => [l.textContent, l.getAttribute('href')])).toEqual([
      ['Accounts', '#inv-accounts-title'], ['Over time', '#inv-history-title'],
      ['Deposits', '#inv-dw-title'], ['Projections', '#inv-projection-title'],
    ]);
    await waitFor(() => expect(tile('Total')).toHaveTextContent('▲ £700 since 31 Aug 2026: £300 put in, £400 growth'));
  });

  it('keeps the longer explanations behind How this works', async () => {
    render(<InvestmentsOverview today={today} categories={categories} />);
    const card = await screen.findByRole('region', { name: 'Projections' });
    const more = within(card).getByText(/Returns are never guaranteed/).closest('.inv-how__more');
    expect(more).not.toBeVisible();
    fireEvent.click(within(card).getByRole('button', { name: 'How this works' }));
    expect(more).toBeVisible();
    expect(within(card).getByRole('button', { name: 'Hide' })).toHaveAttribute('aria-expanded', 'true');
  });

  it('shows each linked account’s growth, and none for accounts without words', async () => {
    investmentsApi.summary.mockResolvedValue(summary({
      groups: [], accounts: ACCOUNTS.map(a => (a.id === 1 ? { ...a, match_terms: ['Vanguard'] } : a)),
    }));
    render(<InvestmentsOverview today={today} categories={categories} />);
    const card = await screen.findByRole('region', { name: 'Your accounts' });
    await within(card).findByRole('rowgroup', { name: 'Investments' });
    const growthOf = name => within(card).getByRole('rowheader', { name: new RegExp(`^${name}`) }).closest('tr').children[5];
    expect(growthOf('Stocks ISA')).toHaveTextContent('+5.8%+£700 since Aug 2026');
    expect(growthOf('Pension')).toHaveTextContent('—');
  });

  it('shows money taken out, and what added accounts already held, apart from growth', async () => {
    const [first, second] = summary().history;
    investmentsApi.summary.mockResolvedValue(summary({
      history: [first, {
        ...second, change: 7100, contributed: -1000, added: 8000, growth: 100, total: 36100,
        by_account: { ...second.by_account, 4: 8000 }, added_by_account: { 4: 8000 },
      }],
    }));
    render(<InvestmentsOverview today={today} categories={categories} />);
    await waitFor(() => expect(tile('Total')).toHaveTextContent('£1,000 taken out, £8,000 in accounts you added, £100 growth'));
    const card = screen.getByRole('region', { name: 'Balances over time' });
    expect(card).toHaveTextContent('+£7,100 in total, of which £1,000 was money you took out, £8,000 was already in accounts you added and +£100 was growth.');
    expect(within(card).getAllByRole('row')[1]).toHaveTextContent('+£8,000 added');
  });

  it('lists the overall totals before the totals by account', async () => {
    investmentsApi.summary.mockResolvedValue(summary({
      accounts: ACCOUNTS.map(a => (a.id === 3 ? { ...a, match_terms: ['Savings'] } : a)),
    }));
    render(<InvestmentsOverview today={today} categories={categories} />);
    const card = await screen.findByRole('region', { name: 'Deposits & Withdrawals' });
    const byAccount = await within(card).findByRole('table', { name: 'Totals by account' });
    const totals = within(card).getByLabelText('Totals');
    expect(totals.compareDocumentPosition(byAccount) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('links an unlinked transaction to an account by its words', async () => {
    investmentsApi.summary.mockResolvedValue(summary({
      accounts: ACCOUNTS.map(a => (a.id === 1 ? { ...a, match_terms: ['Vanguard'] } : a)),
    }));
    render(<InvestmentsOverview today={today} categories={categories} />);
    const card = await screen.findByRole('region', { name: 'Deposits & Withdrawals' });
    fireEvent.click(await within(card).findByRole('button', { name: 'Link Investment Transfer to an account' }));
    const dialog = screen.getByRole('dialog', { name: 'Link to an account' });
    expect(within(dialog).getByLabelText('Account')).toHaveDisplayValue('Stocks ISA'); // an investments account, as it's investing
    expect(within(dialog).getByLabelText('Words to link it by')).toHaveValue('Investment Transfer');
    expect(within(dialog).getByText('Vanguard')).toBeInTheDocument();
    expect(within(dialog).queryByRole('button', { name: 'Remove Vanguard' })).not.toBeInTheDocument(); // only from Edit
    fireEvent.click(within(dialog).getByRole('button', { name: 'Link' }));
    await waitFor(() => expect(investmentsApi.updateAccount).toHaveBeenCalledWith(1, { match_terms: ['Vanguard', 'Investment Transfer'] }));
  });
});
