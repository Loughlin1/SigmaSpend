import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import LedgerRowRead from './LedgerRowRead';

const baseExpense = {
  id: 1,
  date: '01/08/2024',
  description: 'Hotel',
  amount: 120,
  is_income: false,
  account_id: 1,
  category_id: null,
};

const baseProps = {
  isChecked: false,
  onSelectRow: vi.fn(),
  accountName: 'Current Account',
  displayCategory: { icon: '❓', name: 'Uncategorized' },
  onStartEdit: vi.fn(),
  onDelete: vi.fn(),
};

function renderRow(expenseOverrides = {}, holidays = [], props = {}) {
  const expense = { ...baseExpense, ...expenseOverrides };
  return render(
    <table>
      <tbody>
        <LedgerRowRead {...baseProps} {...props} expense={expense} holidays={holidays} />
      </tbody>
    </table>
  );
}

describe('LedgerRowRead', () => {
  it('renders the assigned holiday badge with a fallback flag when the holiday is not in the holidays list', () => {
    renderRow({ holiday_id: 5, holiday_name: 'Summer Trip' }, []);
    expect(screen.getByText(/Summer Trip/)).toBeInTheDocument();
  });

  it('renders the holiday-specific flag when the assigned holiday is present in the holidays list', () => {
    renderRow(
      { holiday_id: 5, holiday_name: 'Summer Trip' },
      [{ id: 5, name: 'Summer Trip', flag: '🏖️' }]
    );
    expect(screen.getByText('🏖️ Summer Trip')).toBeInTheDocument();
  });

  it('does not render a holiday badge when no holiday is assigned', () => {
    renderRow({ holiday_id: null, holiday_name: null }, []);
    expect(screen.queryByText(/✈️/)).not.toBeInTheDocument();
  });

  it('suggests a holiday whose dates cover the transaction', () => {
    renderRow({}, [{ id: 2, name: 'Lisbon', flag: '🇵🇹', start_date: '2024-07-30', end_date: '2024-08-04' }]);
    expect(screen.getByRole('button', { name: 'Add Hotel to Lisbon' })).toHaveTextContent('🇵🇹 Lisbon?');
  });

  it('adds the suggested holiday with one click, without opening the row', () => {
    const onQuickAddHoliday = vi.fn();
    const onRowClick = vi.fn();
    const lisbon = { id: 2, name: 'Lisbon', flag: '🇵🇹', start_date: '2024-07-30', end_date: '2024-08-04' };
    renderRow({}, [lisbon], { onQuickAddHoliday, onRowClick });
    fireEvent.click(screen.getByRole('button', { name: 'Add Hotel to Lisbon' }));
    expect(onQuickAddHoliday).toHaveBeenCalledWith(expect.objectContaining({ id: 1 }), lisbon);
    expect(onRowClick).not.toHaveBeenCalled();
  });

  it('removes the holiday from its ×, without opening the row', () => {
    const onQuickRemoveHoliday = vi.fn();
    const onRowClick = vi.fn();
    renderRow({ holiday_id: 5, holiday_name: 'Lisbon' }, [], { onQuickRemoveHoliday, onRowClick });
    fireEvent.click(screen.getByRole('button', { name: 'Remove Hotel from Lisbon' }));
    expect(onQuickRemoveHoliday).toHaveBeenCalledWith(expect.objectContaining({ id: 1 }));
    expect(onRowClick).not.toHaveBeenCalled();
  });

  it('has no × on a split transaction, whose parts hold the holiday', () => {
    const splits = [{ id: 1, amount: 120, category_id: null, category_path: null }];
    renderRow({ holiday_id: 5, holiday_name: 'Lisbon', splits }, [], { onQuickRemoveHoliday: vi.fn() });
    expect(screen.getByText(/Lisbon/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Remove Hotel/ })).not.toBeInTheDocument();
  });

  it('shows the date on one short line with the full date as a tooltip', () => {
    renderRow();
    const time = screen.getByText('Thu 1 Aug 2024');
    expect(time.tagName).toBe('TIME');
    expect(time).toHaveAttribute('dateTime', '2024-08-01');
    expect(time).toHaveAttribute('title', 'Thursday, 1 August 2024');
  });

  it('shows the full account name and notes under the description', () => {
    renderRow({ notes: 'Two nights' });
    expect(screen.getByText('Current Account')).toBeInTheDocument();
    expect(screen.getByText('Two nights')).toHaveClass('ledger-cell-desc__notes');
  });

  it('flags uncategorised transactions', () => {
    renderRow();
    expect(screen.getByText('Uncategorized')).toHaveClass('ledger-cat--none');
  });

  it('shows a category chip with its icon', () => {
    renderRow({ category_id: 4 }, [], { displayCategory: { icon: '🏨', name: 'Hotels' } });
    const chip = screen.getByText('Hotels').closest('.ledger-cat');
    expect(chip).not.toHaveClass('ledger-cat--none');
    expect(chip).toHaveTextContent('🏨 Hotels');
  });

  it('marks income with a plus sign and says the type for screen readers', () => {
    renderRow({ is_income: true, amount: 1500 });
    const cell = screen.getByText('Income:', { exact: false }).closest('td');
    expect(cell).toHaveTextContent('Income: +£1,500.00');
    expect(cell).toHaveClass('ledger-cell-amount--income');
  });

  it('labels its edit and delete buttons with the transaction', () => {
    const onStartEdit = vi.fn();
    const onDelete = vi.fn();
    renderRow({}, [], { onStartEdit, onDelete });
    fireEvent.click(screen.getByRole('button', { name: 'Edit Hotel' }));
    fireEvent.click(screen.getByRole('button', { name: 'Delete Hotel' }));
    expect(onStartEdit).toHaveBeenCalled();
    expect(onDelete).toHaveBeenCalledWith(1);
  });

  it('opens the details with a click or Enter, but not from its controls', () => {
    const onRowClick = vi.fn();
    renderRow({}, [], { onRowClick });
    const row = screen.getByRole('row');
    fireEvent.click(screen.getByText('Hotel'));
    fireEvent.keyDown(row, { key: 'Enter' });
    fireEvent.click(screen.getByRole('button', { name: 'Edit Hotel' }));
    expect(onRowClick).toHaveBeenCalledTimes(2);
  });
});
