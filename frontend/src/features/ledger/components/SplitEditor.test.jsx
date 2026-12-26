import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import TransactionPanel from './TransactionPanel';
import LedgerRowRead from './LedgerTable/LedgerRowRead';
import { expenseApi } from '../../../api/client';

vi.mock('../../../api/client', () => ({
  rulesApi: { preview: vi.fn() },
  expenseApi: { getAll: vi.fn() },
}));

const CATEGORIES = [{ id: 7, name: 'Eating Out', icon: '🍽️', subcategories: [] }, { id: 8, name: 'Travel', icon: '✈️', subcategories: [] }];
const DINNER = {
  id: 1, date: '05/09/2026', description: 'Dinner', amount: 120, is_income: false, account_id: 1,
  category_id: 7, category_metadata: { full_path: 'Eating Out' }, splits: [], paid_back_by: [],
};
const FROM_SAM = {
  id: 2, date: '02/10/2026', description: 'Sam', amount: 100, is_income: true, account_id: 1,
  category_id: 8, holiday_id: null, notes: '', splits: [], paid_back_by: [],
};
const LINKED = {
  ...FROM_SAM,
  splits: [
    { id: 11, amount: 80, category_id: 7, category_path: 'Eating Out', repays: { id: 1, date: '05/09/2026', description: 'Dinner', amount: 120 } },
    { id: 12, amount: 20, category_id: 8, category_path: 'Travel', repays: null },
  ],
};
const PAID_BACK = { ...DINNER, paid_back_by: [{ amount: 80, expense: { id: 2, date: '02/10/2026', description: 'Sam', amount: 100 } }] };

const renderPanel = (props) => {
  const handlers = { onClose: vi.fn(), onEdit: vi.fn(), onCancelEdit: vi.fn(), onOpenLinked: vi.fn(), onSave: vi.fn().mockResolvedValue() };
  render(<TransactionPanel accountNameMap={{ 1: 'Current' }} categories={CATEGORIES} {...handlers} {...props} />);
  return handlers;
};
const button = (name) => screen.getByRole('button', { name });
const savedSplits = (onSave) => onSave.mock.calls[0][0].splits;

beforeEach(() => { expenseApi.getAll.mockReset().mockResolvedValue({ items: [DINNER], total_count: 1 }); });

describe('splitting a transaction', () => {
  it('splits it and saves the parts', async () => {
    const { onSave } = renderPanel({ mode: 'edit', expense: { ...DINNER, amount: 100 } });
    expect(screen.queryByRole('button', { name: /pays back/ })).not.toBeInTheDocument(); // spending
    fireEvent.click(button('Split across categories'));
    fireEvent.change(screen.getByLabelText('Part 1 amount (£)'), { target: { value: '80' } });
    expect(screen.getByLabelText('Part 2 amount (£)')).toHaveValue(20);
    expect(screen.getByText('Adds up to £100.00')).toBeInTheDocument();
    fireEvent.click(button('Save changes'));
    await waitFor(() => expect(onSave).toHaveBeenCalled());
    expect(savedSplits(onSave)).toEqual([
      { amount: 80, category_id: 7, holiday_id: null, repays_id: null },
      { amount: 20, category_id: null, holiday_id: null, repays_id: null },
    ]);
  });

  it('does not save parts that don’t add up', () => {
    const { onSave } = renderPanel({ mode: 'edit', expense: LINKED });
    fireEvent.change(screen.getByLabelText('Amount (£)'), { target: { value: '110' } });
    fireEvent.click(button('Save changes'));
    expect(screen.getByText('£10.00 still to assign')).toBeInTheDocument();
    expect(onSave).not.toHaveBeenCalled();
  });

  it('stops splitting when only one part is left, and tells the API', async () => {
    const { onSave } = renderPanel({ mode: 'edit', expense: LINKED });
    fireEvent.click(button('Remove part 1'));
    expect(screen.getByLabelText('Category')).toBeInTheDocument();
    fireEvent.click(button('Save changes'));
    await waitFor(() => expect(onSave).toHaveBeenCalled());
    expect(onSave.mock.calls[0][0]).toMatchObject({ splits: [], category_id: 8 });
  });
});

describe('linking a payback', () => {
  it('links the whole transaction to a purchase', async () => {
    const { onSave } = renderPanel({ mode: 'edit', expense: FROM_SAM });
    fireEvent.click(button('Link to what it pays back'));
    fireEvent.click(await screen.findByRole('button', { name: /Dinner/ }));
    expect(screen.getByText(/Counts\s+in September 2026 under Eating Out/)).toBeInTheDocument();
    fireEvent.click(button('Save changes'));
    await waitFor(() => expect(onSave).toHaveBeenCalled());
    expect(savedSplits(onSave)).toEqual([{ amount: 100, category_id: 7, holiday_id: null, repays_id: 1 }]);
  });

  it('searches all spending, and Escape closes only the search', async () => {
    const { onClose, onCancelEdit } = renderPanel({ mode: 'edit', expense: FROM_SAM });
    fireEvent.click(button('Link to what it pays back'));
    expect(await screen.findByRole('button', { name: /Dinner/ })).toBeInTheDocument();
    expect(expenseApi.getAll).toHaveBeenLastCalledWith(expect.objectContaining({ is_income: false, end_date: '2026-10-02' }));
    const search = screen.getByLabelText('Which purchase is this for?');
    fireEvent.change(search, { target: { value: 'train' } });
    await waitFor(() => expect(expenseApi.getAll).toHaveBeenLastCalledWith(expect.objectContaining({ q: 'train' })));
    expect(expenseApi.getAll.mock.lastCall[0]).not.toHaveProperty('end_date');
    fireEvent.keyDown(search, { key: 'Escape' });
    expect(screen.queryByLabelText('Which purchase is this for?')).not.toBeInTheDocument();
    expect(onClose).not.toHaveBeenCalled();
    expect(onCancelEdit).not.toHaveBeenCalled();
  });
});

describe('viewing', () => {
  it('lists the parts and opens the purchase', () => {
    const { onOpenLinked } = renderPanel({ expense: LINKED });
    const parts = screen.getByText('Split into').closest('.tx-facts__row');
    expect(within(parts).getByText('£80.00')).toBeInTheDocument();
    fireEvent.click(within(parts).getByRole('button', { name: /Dinner/ }));
    expect(onOpenLinked).toHaveBeenCalledWith(1);
    expect(screen.queryByText('Make a rule')).not.toBeInTheDocument();
  });

  it('shows how much of a purchase was paid back', () => {
    const { onOpenLinked } = renderPanel({ expense: PAID_BACK });
    expect(screen.getByText('£80.00 of £120.00')).toHaveTextContent('cost you £40.00');
    fireEvent.click(button(/Sam/));
    expect(onOpenLinked).toHaveBeenCalledWith(2);
  });
});

describe('in the table', () => {
  const row = (expense, onStartEdit = vi.fn()) => {
    render(
      <table><tbody>
        <LedgerRowRead
          expense={expense} displayCategory={{ name: 'Travel', icon: '✈️' }} categories={CATEGORIES}
          onQuickCategorize={vi.fn()} onStartEdit={onStartEdit} onSelectRow={vi.fn()}
        />
      </tbody></table>,
    );
    return onStartEdit;
  };

  it('lists a split’s parts, and its category chip opens the editor', () => {
    const onStartEdit = row(LINKED);
    expect(screen.getByText('£80.00 pays back Dinner · £20.00 Travel')).toBeInTheDocument();
    fireEvent.click(button('Split into 2 parts. Edit Sam'));
    expect(onStartEdit).toHaveBeenCalledWith(LINKED);
  });

  it('tags a purchase with what was paid back', () => {
    row(PAID_BACK);
    expect(screen.getByText('£80.00 paid back')).toBeInTheDocument();
  });
});
