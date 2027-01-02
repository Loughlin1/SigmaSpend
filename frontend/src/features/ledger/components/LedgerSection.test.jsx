import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, within, fireEvent } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import LedgerSection from './LedgerSection';
import { checksApi, expenseApi, rulesApi, suggestionsApi, transfersApi } from '../../../api/client';


// The rule preview waits 300ms after typing; allow for a busy test run.
const PREVIEW_WAIT = { timeout: 4000 };
vi.mock('../../../api/client', () => ({
  expenseApi: {
    getAll: vi.fn(),
    getById: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
    delete: vi.fn(),
    bulkClassify: vi.fn(),
  },
  transfersApi: { summary: vi.fn(), match: vi.fn(), check: vi.fn(), link: vi.fn() },
  rulesApi: { create: vi.fn(), preview: vi.fn() },
  suggestionsApi: { summary: vi.fn(), refresh: vi.fn(), accept: vi.fn(), reject: vi.fn(), restore: vi.fn() },
  checksApi: { summary: vi.fn(), run: vi.fn(), dismiss: vi.fn(), reopen: vi.fn() },
}));

const HOLIDAYS = [
  { id: 1, name: 'Paris', destination: 'France', flag: '🇫🇷', expense_count: 2, total_spend: 300 },
];

const EMPTY_ENVELOPE = { items: [], total_count: 0 };

function renderLedger(url = '/transactions') {
  const props = {
    accountNameMap: {},
    categories: [],
    holidays: HOLIDAYS,
    triggerGlobalRefresh: vi.fn(),
  };
  return render(
    <MemoryRouter initialEntries={[url]}>
      <LedgerSection {...props} />
    </MemoryRouter>,
  );
}

const lastFetch = () => expenseApi.getAll.mock.calls.at(-1)[0];

describe('LedgerSection', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    expenseApi.getAll.mockResolvedValue(EMPTY_ENVELOPE);
    suggestionsApi.summary.mockResolvedValue({ pending: 0, confident: 0, uncategorised: 0, confident_from: 0.8 });
    checksApi.summary.mockResolvedValue({ flagged: 0 });
    transfersApi.summary.mockResolvedValue({ unmatched: 0, likely: 0 });
    transfersApi.match.mockResolvedValue({ status: null, other: null, options: [] });
  });

  describe('suggested categories', () => {
    const waiting = { pending: 2, confident: 1, uncategorised: 5, confident_from: 0.8 };

    it('shows only the suggestions, and all transactions again', async () => {
      suggestionsApi.summary.mockResolvedValue(waiting);
      renderLedger('/transactions?q=tesco');
      fireEvent.click(await screen.findByRole('button', { name: 'Show only these' }));
      await waitFor(() => expect(lastFetch().suggested).toBe('true'));
      expect(lastFetch().q).toBeUndefined(); // the count covers everything, so other filters go
      expect(screen.getByText('Has a suggested category')).toBeInTheDocument();
      fireEvent.click(screen.getByRole('button', { name: 'Show all transactions' }));
      await waitFor(() => expect(lastFetch().suggested).toBeUndefined());
    });

    it('looks for suggestions and reloads the rows', async () => {
      suggestionsApi.summary.mockResolvedValue({ ...waiting, pending: 0 });
      suggestionsApi.refresh.mockResolvedValue(waiting);
      renderLedger();
      const button = await screen.findByRole('button', { name: 'Suggest categories' });
      const before = expenseApi.getAll.mock.calls.length;
      fireEvent.click(button);
      expect(await screen.findByText('Found suggestions for 2 transactions.')).toBeInTheDocument();
      expect(expenseApi.getAll.mock.calls.length).toBe(before + 1);
      expect(screen.getByText('2 suggested categories')).toBeInTheDocument();
    });

    it('says why it can’t suggest yet', async () => {
      suggestionsApi.summary.mockResolvedValue({ ...waiting, pending: 0 });
      suggestionsApi.refresh.mockRejectedValue({ response: { data: { detail: 'Can’t suggest categories yet.' } } });
      renderLedger();
      fireEvent.click(await screen.findByRole('button', { name: 'Suggest categories' }));
      expect(await screen.findByRole('alert')).toHaveTextContent('Can’t suggest categories yet.');
    });

    it('still shows the ledger when suggestions can’t load', async () => {
      const quiet = vi.spyOn(console, 'error').mockImplementation(() => {});
      suggestionsApi.summary.mockRejectedValue(new Error('down'));
      renderLedger();
      expect(await screen.findByText('No transactions found')).toBeInTheDocument();
      expect(screen.queryByRole('region', { name: 'Suggested categories' })).not.toBeInTheDocument();
      quiet.mockRestore();
    });
  });

  describe('transactions worth checking', () => {
    const FLAGGED = {
      id: 1, date: '01/09/2026', description: 'ALDI', amount: 84, is_income: false, account_id: 1, category_id: 2,
      flags: [
        { id: 7, kind: 'amount', reason: '£84.00, when about £12.00 is usual for this one' },
        { id: 8, kind: 'category', reason: 'Filed as Travel, but looks like Food', suggested_category_id: 3 },
        { id: 9, kind: 'duplicate', reason: 'Looks the same as “ALDI STORES” on 31 Aug 2026', other_id: 5 },
      ],
    };
    const openFlagged = async () => {
      expenseApi.getAll.mockResolvedValue({ items: [FLAGGED], total_count: 1 });
      checksApi.summary.mockResolvedValue({ flagged: 1 });
      renderLedger();
      fireEvent.click(await screen.findByText('Unusual amount'));
      return within(await screen.findByRole('region', { name: 'Worth checking' }));
    };

    it('shows only those, and all transactions again', async () => {
      checksApi.summary.mockResolvedValue({ flagged: 3 });
      renderLedger('/transactions?q=tesco');
      expect(await screen.findByText('3 transactions worth checking')).toBeInTheDocument();
      fireEvent.click(screen.getByRole('button', { name: 'Show only these' }));
      await waitFor(() => expect(lastFetch().flagged).toBe('true'));
      expect(lastFetch().q).toBeUndefined();
      fireEvent.click(screen.getByRole('button', { name: 'Show all transactions' }));
      await waitFor(() => expect(lastFetch().flagged).toBeUndefined());
    });

    it('checks on request, saying when categories couldn’t be', async () => {
      checksApi.run.mockResolvedValue({ flagged: 1, categories_checked: false });
      renderLedger();
      fireEvent.click(await screen.findByRole('button', { name: 'Check transactions' }));
      expect(await screen.findByText(/^Found 1 transaction worth checking\. There’s too little/)).toBeInTheDocument();
      expect(screen.getByText('1 transaction worth checking')).toBeInTheDocument();
    });

    it('says when checking fails', async () => {
      checksApi.run.mockRejectedValue(new Error('down'));
      renderLedger();
      fireEvent.click(await screen.findByRole('button', { name: 'Check transactions' }));
      expect(await screen.findByText(/Couldn’t check your transactions/)).toBeInTheDocument();
    });

    it('explains each flag, and one can be marked as fine and undone', async () => {
      const flags = await openFlagged();
      expect(flags.getByText(/£84.00, when about £12.00 is usual/)).toBeInTheDocument();
      checksApi.dismiss.mockResolvedValue({ updated: 1 });
      checksApi.reopen.mockResolvedValue({ updated: 1 });
      fireEvent.click(flags.getByRole('button', { name: 'Unusual amount: looks fine' }));
      fireEvent.click(await flags.findByRole('button', { name: 'Undo' }));
      expect(checksApi.dismiss).toHaveBeenCalledWith([7]);
      expect(await flags.findByText(/£84.00, when about £12.00 is usual/)).toBeInTheDocument();
      expect(checksApi.reopen).toHaveBeenCalledWith([7]);
    });

    it('keeps the flag and says so when marking it fine fails', async () => {
      const flags = await openFlagged();
      checksApi.dismiss.mockRejectedValue(new Error('down'));
      fireEvent.click(flags.getByRole('button', { name: 'Unusual amount: looks fine' }));
      expect(await flags.findByRole('alert')).toHaveTextContent('Couldn’t save that');
      expect(flags.getByText(/£84.00/)).toBeInTheDocument();
    });

    it('moves it to the likelier category', async () => {
      const flags = await openFlagged();
      expenseApi.update.mockResolvedValue({ ...FLAGGED, category_id: 3, flags: [] });
      fireEvent.click(flags.getByRole('button', { name: /^Move to/ }));
      await waitFor(() => expect(expenseApi.update).toHaveBeenCalledWith(1, expect.objectContaining({ category_id: 3 })));
      expect(await screen.findByText(/Moved to/)).toBeInTheDocument();
    });

    it('opens the transaction it looks the same as', async () => {
      const flags = await openFlagged();
      expenseApi.getById.mockResolvedValue({ ...FLAGGED, id: 5, description: 'ALDI STORES', flags: [] });
      fireEvent.click(flags.getByRole('button', { name: 'See the other one' }));
      expect(await screen.findByRole('heading', { name: 'ALDI STORES' })).toBeInTheDocument();
    });
  });

  it('fetches expenses without a holiday filter by default', async () => {
    renderLedger();
    await waitFor(() => expect(expenseApi.getAll).toHaveBeenCalled());
    expect(lastFetch().holiday_id).toBeUndefined();
    expect(lastFetch().skip).toBe(0);
  });

  it('applies filters from the URL (e.g. a drill-down link)', async () => {
    renderLedger('/transactions?holiday_id=1&category=Food');
    await waitFor(() => expect(expenseApi.getAll).toHaveBeenCalled());
    expect(lastFetch()).toMatchObject({ holiday_id: '1', category: 'Food' });
    expect(screen.getByText('Holiday: 🇫🇷 Paris')).toBeInTheDocument();
  });

  it('fetches the page given in the URL', async () => {
    expenseApi.getAll.mockResolvedValue({ items: [], total_count: 100 });
    renderLedger('/transactions?page=3');
    await waitFor(() => expect(expenseApi.getAll).toHaveBeenCalled());
    expect(expenseApi.getAll.mock.calls[0][0]).toMatchObject({ page: 3, skip: 50 });
  });

  it('uses rows per page from the URL, and fetches again when it changes', async () => {
    expenseApi.getAll.mockResolvedValue({
      items: [{ id: 1, date: '29/09/2026', description: 'Coffee', amount: 3.5, is_income: false, account_id: 1, category_id: null }],
      total_count: 300,
    });
    renderLedger('/transactions?page=3&per_page=50');
    await screen.findByText('Coffee');
    expect(expenseApi.getAll.mock.calls[0][0]).toMatchObject({ page: 3, limit: 50, skip: 100 });
    const [select] = screen.getAllByRole('combobox', { name: 'Per page' });
    expect(select).toHaveValue('50');
    fireEvent.change(select, { target: { value: '100' } });
    await waitFor(() => expect(lastFetch()).toMatchObject({ page: 1, limit: 100, skip: 0 }));
  });

  it('moves a page number past the end back to the last page', async () => {
    expenseApi.getAll.mockResolvedValue({ items: [], total_count: 30 }); // 2 pages of 25
    renderLedger('/transactions?page=9');
    await waitFor(() => expect(lastFetch()).toMatchObject({ page: 2 }));
  });

  it('offers Add transaction and Refresh beside the search', async () => {
    renderLedger();
    await waitFor(() => expect(expenseApi.getAll).toHaveBeenCalledTimes(1));
    fireEvent.click(screen.getByRole('button', { name: '+ Add transaction' }));
    expect(screen.getByRole('dialog', { name: 'New transaction' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Close panel' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Refresh transactions' }));
    await waitFor(() => expect(expenseApi.getAll).toHaveBeenCalledTimes(2));
  });

  it('shows money in, out and net for everything matching the filters', async () => {
    expenseApi.getAll.mockResolvedValue({
      items: [{ id: 1, date: '29/09/2026', description: 'Coffee', amount: 3.5, is_income: false, account_id: 1, category_id: null }],
      total_count: 40,
      total_income: 1200,
      total_expenses: 950.25,
    });
    renderLedger('/transactions?q=coffee');
    await screen.findByText('Money out');
    expect(screen.getByText('Money out').nextSibling).toHaveTextContent('£950.25');
    expect(screen.getByText('Money in').nextSibling).toHaveTextContent('£1,200.00');
    expect(screen.getByText('Net').nextSibling).toHaveTextContent('+£249.75');
    expect(screen.getByText('Across all 40 transactions matching your filters')).toBeInTheDocument();
  });

  it('focuses the search box when "/" is pressed', async () => {
    renderLedger();
    await waitFor(() => expect(expenseApi.getAll).toHaveBeenCalled());
    fireEvent.keyDown(document.body, { key: '/' });
    expect(screen.getByRole('searchbox', { name: 'Search transactions' })).toHaveFocus();
  });

  describe('transaction panel', () => {
    const CATEGORIES = [{ id: 7, name: 'Groceries', icon: '🛒', subcategories: [] }, { id: 8, name: 'Eating Out', icon: '🍽️', subcategories: [] }];
    const ROWS = [
      { id: 1, date: '29/09/2026', description: 'Tesco', amount: 40, is_income: false, account_id: 1, category_id: null, holiday_id: 1, holiday_name: 'Paris', transaction_hash: 'abc123' },
      { id: 2, date: '28/09/2026', description: 'Pret', amount: 6.5, is_income: false, account_id: 1, category_id: 8, transaction_hash: 'def456' },
    ];

    function renderWithRows(holidays = HOLIDAYS, { path = '/transactions', total = 2 } = {}) {
      expenseApi.getAll.mockResolvedValue({ items: ROWS, total_count: total });
      return render(
        <MemoryRouter initialEntries={[path]}>
          <LedgerSection
            accountNameMap={{ 1: 'Current Account' }}
            categories={CATEGORIES}
            holidays={holidays}
            triggerGlobalRefresh={vi.fn()}
          />
        </MemoryRouter>,
      );
    }

    it('matches an uncategorised transaction with a transfer', async () => {
      transfersApi.summary.mockResolvedValue({ unmatched: 3, likely: 1 });
      const option = { id: 9, date: '30/09/2026', description: 'Card payment', amount: 40, account_name: 'Current', category_name: 'Transfers', file_id: 1, category_id: 12 };
      transfersApi.match.mockResolvedValue({ status: null, other: null, options: [option] });
      expenseApi.getAll.mockResolvedValue({ items: ROWS, total_count: 2 });
      expenseApi.bulkClassify.mockResolvedValue({ updated: 1 });
      expenseApi.getById.mockResolvedValue({ ...ROWS[0], category_id: 12, category_metadata: { name: 'Transfers', full_path: 'Transfers' } });
      renderLedger();
      expect(await screen.findByText('3 transfers are missing the other side')).toBeInTheDocument();
      fireEvent.click(screen.getByText('Tesco'));
      fireEvent.click(await screen.findByRole('button', { name: 'Match with Card payment' }));
      await waitFor(() => expect(expenseApi.bulkClassify).toHaveBeenCalledWith([1], 12));
      await waitFor(() => expect(transfersApi.match.mock.calls.length).toBeGreaterThan(1)); // looks again
    });

    it('checks transfers in place of the table, and looks again after a fix', async () => {
      const side = (id, description) => ({ id, description, date: '29/09/2026', amount: 40, account_name: 'Current', category_name: 'Transfers' });
      const late = { reason: 'late', money_out: side(1, 'Card payment'), money_in: side(9, 'Received'), file_ids: [], category_id: 12, days: 9, difference: 0 };
      const nothing = { transfers: 2, matched: 0, category_id: 12, suggestions: [], unfiled: [], missing: [], uncertain: [] };
      transfersApi.check.mockResolvedValueOnce({ ...nothing, suggestions: [late] }).mockResolvedValue(nothing);
      transfersApi.link.mockResolvedValue();
      expenseApi.getAll.mockResolvedValue({ items: ROWS, total_count: 2 });
      renderLedger('/transactions?q=tesco');
      fireEvent.click(await screen.findByRole('button', { name: 'Check transfers' }));
      expect(screen.queryByRole('table')).not.toBeInTheDocument();
      fireEvent.click(await screen.findByRole('button', { name: /^Link Card payment/ }));
      await waitFor(() => expect(transfersApi.link).toHaveBeenCalledWith(1, 9));
      expect(await screen.findByText(/Nothing stands out/)).toBeInTheDocument();
      fireEvent.click(screen.getByRole('button', { name: 'Back to transactions' }));
      expect(await screen.findByRole('table')).toBeInTheDocument();
      expect(lastFetch().q).toBe('tesco'); // filters are kept
    });

    it('opens a nearby transaction and goes back to the one you were on', async () => {
      const nearby = { ...ROWS[1], id: 3, description: 'Hidden by the filter' };
      expenseApi.getAll.mockImplementation(async (params) => (
        params.start_date && !params.q ? { items: [ROWS[0], nearby], total_count: 2 } : { items: ROWS, total_count: 2 }));
      renderLedger('/transactions?category=Uncategorized');
      fireEvent.click(await screen.findByText('Tesco'));
      fireEvent.click(await screen.findByRole('button', { name: /^Hidden by the filter/ }));
      expect(await screen.findByRole('heading', { name: 'Hidden by the filter' })).toBeInTheDocument();
      fireEvent.click(screen.getByRole('button', { name: '← Back to Tesco' }));
      expect(await screen.findByRole('heading', { name: 'Tesco' })).toBeInTheDocument();
      expect(screen.getByText('1 of 2')).toBeInTheDocument();
      expect(screen.queryByRole('button', { name: /Back to/ })).not.toBeInTheDocument();
    });

    it('opens a row in the panel and steps to the next one', async () => {
      renderWithRows();
      fireEvent.click(await screen.findByText('Tesco'));
      const dialog = screen.getByRole('dialog', { name: 'Transaction' });
      expect(dialog).toHaveTextContent('1 of 2');
      expect(dialog).toHaveTextContent('£40.00');
      fireEvent.click(screen.getByRole('button', { name: 'Next transaction' }));
      expect(screen.getByRole('dialog')).toHaveTextContent('Pret');
      expect(screen.getByRole('button', { name: 'Next transaction' })).toBeDisabled();
    });

    it('edits from the row, saves every field and stays open', async () => {
      expenseApi.update.mockResolvedValue({ ...ROWS[0], description: 'Tesco Extra' });
      renderWithRows();
      fireEvent.click(await screen.findByRole('button', { name: 'Edit Tesco' }));
      const description = screen.getByRole('textbox', { name: 'Description' });
      fireEvent.change(description, { target: { value: 'Tesco Extra' } });
      fireEvent.click(screen.getByRole('button', { name: 'Save changes' }));

      await waitFor(() => expect(expenseApi.update).toHaveBeenCalledWith(1, {
        account_id: 1, date: '2026-09-29', amount: 40, is_income: false,
        description: 'Tesco Extra', notes: null, category_id: null, holiday_id: 1,
      }));
      expect(await screen.findByText(/Changes saved/)).toBeInTheDocument();
      expect(screen.getByRole('dialog', { name: 'Transaction' })).toBeInTheDocument();
    });

    it('changes a category from the chip and can undo it', async () => {
      expenseApi.update.mockResolvedValue({});
      renderWithRows();
      fireEvent.click(await screen.findByRole('button', { name: /Change category for Tesco/ }));
      fireEvent.mouseDown(screen.getByRole('option', { name: /Groceries/ }));

      await waitFor(() => expect(expenseApi.update).toHaveBeenCalledWith(1, expect.objectContaining({ category_id: 7 })));
      expect(expenseApi.update.mock.calls[0][1]).not.toHaveProperty('holiday_id');
      fireEvent.click(await screen.findByRole('button', { name: 'Undo' }));
      await waitFor(() => expect(expenseApi.update).toHaveBeenLastCalledWith(1, expect.objectContaining({ category_id: null })));
    });

    it('removes a holiday from its × and can undo it', async () => {
      expenseApi.update.mockResolvedValue({});
      renderWithRows();
      fireEvent.click(await screen.findByRole('button', { name: 'Remove Tesco from Paris' }));
      await waitFor(() => expect(expenseApi.update).toHaveBeenCalledWith(1, expect.objectContaining({ holiday_id: null })));
      expect(expenseApi.update.mock.calls[0][1]).not.toHaveProperty('category_id');
      fireEvent.click(await screen.findByRole('button', { name: 'Undo' }));
      await waitFor(() => expect(expenseApi.update).toHaveBeenLastCalledWith(1, expect.objectContaining({ holiday_id: 1 })));
    });

    describe('suggested holiday', () => {
      const ROME = { id: 9, name: 'Rome', flag: '🇮🇹', start_date: '2026-09-27', end_date: '2026-09-28' };

      it('is added from its chip and can be undone', async () => {
        expenseApi.update.mockResolvedValue({});
        renderWithRows([...HOLIDAYS, ROME]);
        fireEvent.click(await screen.findByRole('button', { name: 'Add Pret to Rome' }));

        await waitFor(() => expect(expenseApi.update).toHaveBeenCalledWith(2, expect.objectContaining({ holiday_id: 9, date: '2026-09-28' })));
        expect(expenseApi.update.mock.calls[0][1]).not.toHaveProperty('category_id');
        expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
        fireEvent.click(await screen.findByRole('button', { name: 'Undo' }));
        await waitFor(() => expect(expenseApi.update).toHaveBeenLastCalledWith(2, expect.objectContaining({ holiday_id: null })));
      });

      it('stays on the current page while it saves', async () => {
        expenseApi.update.mockResolvedValue({});
        renderWithRows([...HOLIDAYS, ROME], { path: '/transactions?page=2', total: 500 });
        fireEvent.click(await screen.findByRole('button', { name: 'Add Pret to Rome' }));
        await screen.findByRole('button', { name: 'Undo' });
        expect(expenseApi.getAll.mock.calls.every(([params]) => params.page === 2)).toBe(true);
      });

      it('says so when it could not be added', async () => {
        vi.spyOn(console, 'error').mockImplementation(() => {});
        expenseApi.update.mockRejectedValue(new Error('down'));
        renderWithRows([...HOLIDAYS, ROME]);
        fireEvent.click(await screen.findByRole('button', { name: 'Add Pret to Rome' }));
        expect(await screen.findByText(/Couldn’t add it to the holiday/)).toBeInTheDocument();
      });

      it('is added from the view panel without opening the edit form', async () => {
        expenseApi.update.mockResolvedValue({ ...ROWS[1], holiday_id: 9, holiday_name: 'Rome' });
        renderWithRows([...HOLIDAYS, ROME]);
        fireEvent.click(await screen.findByText('Pret'));
        fireEvent.click(screen.getByRole('button', { name: 'Add it' }));
        expect(await screen.findByText(/Added to Rome/)).toBeInTheDocument();
        expect(expenseApi.update).toHaveBeenCalledWith(2, expect.objectContaining({ holiday_id: 9 }));
        expect(screen.getByRole('dialog', { name: 'Transaction' })).toBeInTheDocument();
      });
    });

    it('creates the rule after saving and reports how many it filed', async () => {
      expenseApi.update.mockResolvedValue({ ...ROWS[1] });
      rulesApi.preview.mockResolvedValue({
        keyword: 'pret', match_count: 4, uncategorised_count: 2, same_category_count: 2,
        other_category_count: 0, duplicate: false, examples: [],
      });
      rulesApi.create.mockResolvedValue({ id: 1, applied_count: 2 });
      renderWithRows();
      fireEvent.click(await screen.findByText('Pret'));
      fireEvent.click(screen.getByRole('button', { name: 'Make a rule' }));
      await screen.findByRole('checkbox', { name: /Also file the 2 uncategorised/ }, PREVIEW_WAIT);
      fireEvent.click(screen.getByRole('button', { name: 'Create rule' }));

      await waitFor(() => expect(rulesApi.create).toHaveBeenCalledWith({
        keyword: 'pret', match_field: 'description', category_id: 8, apply_to_uncategorised: true,
      }));
      expect(await screen.findByText(/Rule added and 2 more transactions filed/)).toBeInTheDocument();
    });

    it('keeps the saved transaction and explains when the rule fails', async () => {
      expenseApi.update.mockResolvedValue({ ...ROWS[1] });
      rulesApi.preview.mockResolvedValue({
        keyword: 'pret', match_count: 1, uncategorised_count: 0, same_category_count: 1,
        other_category_count: 0, duplicate: false, examples: [],
      });
      rulesApi.create.mockRejectedValue({ response: { data: { detail: 'A rule for this keyword already exists.' } } });
      renderWithRows();
      fireEvent.click(await screen.findByText('Pret'));
      fireEvent.click(screen.getByRole('button', { name: 'Make a rule' }));
      await screen.findByText(/1 already filed there/, {}, PREVIEW_WAIT);
      fireEvent.click(screen.getByRole('button', { name: 'Create rule' }));
      expect(await screen.findByText(/Changes saved, but the rule wasn’t created: A rule for this keyword already exists/)).toBeInTheDocument();
    });

    it('"See all" swaps the ledger to a search for similar transactions', async () => {
      renderWithRows();
      fireEvent.click(await screen.findByText('Tesco'));
      fireEvent.click(await screen.findByRole('link', { name: /See all 2 on the Transactions page/ }));
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
      await waitFor(() => expect(lastFetch()).toMatchObject({ q: 'tesco' }));
    });
  });
});
