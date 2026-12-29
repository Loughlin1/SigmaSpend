import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import LedgerTable from './LedgerTable';
import { expenseApi, suggestionsApi } from '../../../../api/client';

vi.mock('../../../../api/client', () => ({
  expenseApi: {
    bulkClassify: vi.fn(),
    bulkDelete: vi.fn(),
    bulkUpdateType: vi.fn(),
    bulkReclassify: vi.fn(),
    bulkAssignHoliday: vi.fn(),
  },
  suggestionsApi: { accept: vi.fn(), reject: vi.fn(), restore: vi.fn() },
}));

const makeExpenses = (n, offset = 0) => Array.from({ length: n }, (_, i) => ({
  id: offset + i + 1,
  date: '01/02/2024',
  description: `Item ${offset + i + 1}`,
  amount: 10,
  is_income: false,
  account_id: 1,
  category_id: null,
}));

const rowCheckbox = (n) => screen.getByRole('checkbox', { name: `Select Item ${n}` });

describe('LedgerTable', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.localStorage.clear();
  });

  it('marks the header checkbox indeterminate when only some rows are selected', () => {
    render(<LedgerTable expenses={makeExpenses(3)} totalCount={3} />);
    fireEvent.click(rowCheckbox(1));
    const header = screen.getByRole('checkbox', { name: /Select all on this page/ });
    expect(header.indeterminate).toBe(true);
    expect(header.checked).toBe(false);
  });

  it('selects a range with shift-click', () => {
    render(<LedgerTable expenses={makeExpenses(5)} totalCount={5} />);
    fireEvent.click(rowCheckbox(1));
    fireEvent.click(rowCheckbox(4), { shiftKey: true });
    [1, 2, 3, 4].forEach(n => expect(rowCheckbox(n)).toBeChecked());
    expect(rowCheckbox(5)).not.toBeChecked();
    expect(screen.getByText(/transactions selected/)).toBeInTheDocument();
    expect(screen.getByText('£40.00 out')).toBeInTheDocument();
  });

  it('drops the selection when the rows change (new page or filters)', () => {
    const { rerender } = render(<LedgerTable expenses={makeExpenses(3)} totalCount={6} />);
    fireEvent.click(rowCheckbox(1));
    expect(screen.getByRole('region', { name: 'Bulk actions' })).toBeInTheDocument();

    rerender(<LedgerTable expenses={makeExpenses(3, 3)} totalCount={6} page={2} limit={3} />);
    expect(screen.queryByRole('region', { name: 'Bulk actions' })).not.toBeInTheDocument();
  });

  it('shows the visible range in the pagination strip', () => {
    render(<LedgerTable expenses={makeExpenses(25)} totalCount={120} page={2} limit={25} />);
    expect(screen.getAllByText('26–50')[0]).toBeInTheDocument();
  });

  it('toggles date sort from the column header', () => {
    const onSortDateChange = vi.fn();
    render(<LedgerTable expenses={makeExpenses(2)} totalCount={2} sortDate="desc" onSortDateChange={onSortDateChange} />);
    fireEvent.click(screen.getByRole('button', { name: /Date/ }));
    expect(onSortDateChange).toHaveBeenCalledWith('asc');
  });

  it('offers to clear filters when nothing matches', () => {
    const onClearFilters = vi.fn();
    render(<LedgerTable expenses={[]} totalCount={0} hasActiveFilters onClearFilters={onClearFilters} />);
    fireEvent.click(screen.getByRole('button', { name: 'Clear all filters' }));
    expect(onClearFilters).toHaveBeenCalledOnce();
  });

  it('refreshes straight away and shows a toast after a bulk action', async () => {
    expenseApi.bulkReclassify.mockResolvedValueOnce({ updated: 1, no_match: 0, skipped: 1 });
    const onBulkUpdateSuccess = vi.fn();
    render(<LedgerTable expenses={makeExpenses(2)} totalCount={2} onBulkUpdateSuccess={onBulkUpdateSuccess} />);

    fireEvent.click(screen.getByRole('checkbox', { name: /Select all on this page/ }));
    fireEvent.click(screen.getByRole('button', { name: /Re-run Rules/ }));

    await waitFor(() => expect(onBulkUpdateSuccess).toHaveBeenCalledOnce());
    expect(expenseApi.bulkReclassify).toHaveBeenCalledWith([1, 2]);
    expect(screen.getByRole('status')).toHaveTextContent('Re-ran automation rules: 1 transaction categorised, 1 already categorised and left unchanged.');
  });

  describe('suggested categories', () => {
    const categories = [{ id: 7, name: 'Groceries', icon: '🛒', subcategories: [] }];
    const summary = { pending: 3, confident: 2, uncategorised: 4, confident_from: 0.8 };
    const rows = () => makeExpenses(4).map((e, i) => ({
      ...e, suggestion: [0.95, 0.8, 0.799][i] ? { category_id: 7, confidence: [0.95, 0.8, 0.799][i] } : null,
    }));
    const renderTable = (props = {}) => render(
      <LedgerTable expenses={rows()} totalCount={4} categories={categories} suggestions={summary} {...props} />);

    it('accepts one, with undo', async () => {
      suggestionsApi.accept.mockResolvedValue({ updated: 1 });
      suggestionsApi.restore.mockResolvedValue({ updated: 1 });
      const onBulkUpdateSuccess = vi.fn();
      const onRowClick = vi.fn();
      renderTable({ onBulkUpdateSuccess, onRowClick });
      fireEvent.click(screen.getByRole('button', { name: 'Accept Groceries for Item 1, 95% sure' }));
      expect(await screen.findByText('Moved “Item 1” to Groceries.')).toBeInTheDocument();
      expect(suggestionsApi.accept).toHaveBeenCalledWith([{ expense_id: 1, category_id: 7 }]);
      expect(onRowClick).not.toHaveBeenCalled();

      fireEvent.click(screen.getByRole('button', { name: 'Undo' }));
      await waitFor(() => expect(onBulkUpdateSuccess).toHaveBeenCalledTimes(2));
      expect(suggestionsApi.restore).toHaveBeenCalledWith([{ expense_id: 1, category_id: 7 }]);
    });

    it('rejects one', async () => {
      suggestionsApi.reject.mockResolvedValue({ updated: 1 });
      renderTable();
      fireEvent.click(screen.getByRole('button', { name: 'Reject Groceries for Item 3' }));
      expect(await screen.findByText(/won’t be suggested for “Item 3” again/)).toBeInTheDocument();
      expect(suggestionsApi.reject).toHaveBeenCalledWith([3]);
    });

    it('accepts together only the ones sure enough, on this page', async () => {
      suggestionsApi.accept.mockResolvedValue({ updated: 2 });
      renderTable();
      expect(screen.getByText('79%')).toBeInTheDocument(); // rounded down, so it doesn't look like 80%
      fireEvent.click(screen.getByRole('button', { name: 'Accept 2 on this page (80%+ sure)' }));
      expect(await screen.findByText('Categorised 2 transactions as suggested.')).toBeInTheDocument();
      expect(suggestionsApi.accept).toHaveBeenCalledWith([
        { expense_id: 1, category_id: 7 }, { expense_id: 2, category_id: 7 }]);
    });

    it('says when a suggestion had already changed', async () => {
      suggestionsApi.accept.mockResolvedValue({ updated: 0 });
      renderTable();
      fireEvent.click(screen.getByRole('button', { name: /^Accept Groceries for Item 1/ }));
      expect(await screen.findByRole('alert')).toHaveTextContent('That suggestion has changed since');
    });

    it('lets you choose another category instead', () => {
      renderTable({ onExpenseSaved: vi.fn() });
      fireEvent.click(screen.getByRole('button', { name: 'Choose another category for Item 1' }));
      expect(screen.getByRole('combobox', { name: 'Category for Item 1' })).toBeInTheDocument();
    });

    it('hides the bar when everything has a category', () => {
      renderTable({ expenses: makeExpenses(1), suggestions: { ...summary, pending: 0, uncategorised: 0 } });
      expect(screen.queryByRole('region', { name: 'Suggested categories' })).not.toBeInTheDocument();
    });
  });

  it('opens the detail sidebar when a row is clicked, but not when its checkbox is', () => {
    const onRowClick = vi.fn();
    const expenses = makeExpenses(1);
    render(<LedgerTable expenses={expenses} totalCount={1} onRowClick={onRowClick} />);

    fireEvent.click(rowCheckbox(1));
    expect(onRowClick).not.toHaveBeenCalled();

    fireEvent.click(screen.getByText('Item 1'));
    expect(onRowClick).toHaveBeenCalledWith(expenses[0]);
  });
});
