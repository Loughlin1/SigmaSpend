import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import BulkActionsPanel from './BulkActionsPanel';

const CATEGORIES = [
  { id: 1, name: 'Food', icon: '🍔', subcategories: [{ id: 11, name: 'Groceries' }] },
  { id: 2, name: 'Transport', icon: '🚗', subcategories: [] },
];

const HOLIDAYS = [{ id: 7, name: 'Paris', destination: 'France', flag: '🇫🇷' }];

const baseProps = {
  selectedCount: 3,
  selectedTotals: { spent: 42.5, received: 0 },
  bulkCategory: '',
  setBulkCategory: vi.fn(),
  bulkUpdating: false,
  onBulkCategorize: vi.fn(),
  onBulkDelete: vi.fn(),
  onBulkUpdateType: vi.fn(),
  onBulkReclassify: vi.fn(),
  onBulkExport: vi.fn(),
  onBulkAssignHoliday: vi.fn(),
  onClearSelection: vi.fn(),
  categories: CATEGORIES,
};

const openCategorize = () => fireEvent.click(screen.getByRole('button', { name: /Categorize/ }));

describe('BulkActionsPanel', () => {
  beforeEach(() => vi.clearAllMocks());

  it('renders nothing when selectedCount is 0', () => {
    const { container } = render(<BulkActionsPanel {...baseProps} selectedCount={0} />);
    expect(container).toBeEmptyDOMElement();
  });

  it('shows the selected count and the total of the selection', () => {
    render(<BulkActionsPanel {...baseProps} />);
    expect(screen.getByText(/transactions selected/)).toBeInTheDocument();
    expect(screen.getByText('3')).toBeInTheDocument();
    expect(screen.getByText('£42.50 out')).toBeInTheDocument();
  });

  it('uses singular "transaction" for count of 1', () => {
    render(<BulkActionsPanel {...baseProps} selectedCount={1} />);
    expect(screen.getByText(/transaction selected/)).toBeInTheDocument();
    expect(screen.queryByText(/transactions selected/)).not.toBeInTheDocument();
  });

  it('shows every action as a button, without a dropdown step', () => {
    render(<BulkActionsPanel {...baseProps} holidays={HOLIDAYS} />);
    ['Categorize', 'Holiday', 'Type', 'Re-run Rules', 'Export CSV', 'Delete'].forEach(name => {
      expect(screen.getByRole('button', { name: new RegExp(name) })).toBeInTheDocument();
    });
  });

  it('hides the Holiday action when there are no holidays', () => {
    render(<BulkActionsPanel {...baseProps} holidays={[]} />);
    expect(screen.queryByRole('button', { name: /Holiday/ })).not.toBeInTheDocument();
  });

  it('runs one-click actions immediately', () => {
    render(<BulkActionsPanel {...baseProps} />);
    fireEvent.click(screen.getByRole('button', { name: /Re-run Rules/ }));
    expect(baseProps.onBulkReclassify).toHaveBeenCalledOnce();
    fireEvent.click(screen.getByRole('button', { name: /Export CSV/ }));
    expect(baseProps.onBulkExport).toHaveBeenCalledOnce();
    fireEvent.click(screen.getByRole('button', { name: /Delete/ }));
    expect(baseProps.onBulkDelete).toHaveBeenCalledOnce();
  });

  it('opens the category drawer, with Apply disabled until a category is chosen', () => {
    render(<BulkActionsPanel {...baseProps} />);
    openCategorize();
    expect(screen.getByRole('button', { name: 'Apply Category' })).toBeDisabled();
  });

  it('calls onBulkCategorize once a category has been chosen', () => {
    render(<BulkActionsPanel {...baseProps} bulkCategory="11" />);
    openCategorize();
    fireEvent.click(screen.getByRole('button', { name: 'Apply Category' }));
    expect(baseProps.onBulkCategorize).toHaveBeenCalledOnce();
  });

  it('offers Uncategorized as an explicit choice', () => {
    render(<BulkActionsPanel {...baseProps} />);
    openCategorize();
    fireEvent.focus(screen.getByRole('combobox', { name: 'Category' }));
    fireEvent.mouseDown(screen.getByRole('option', { name: /Uncategorized/ }));
    expect(baseProps.setBulkCategory).toHaveBeenCalledWith('none');
  });

  it('toggles the drawer closed when its button is clicked again', () => {
    render(<BulkActionsPanel {...baseProps} />);
    openCategorize();
    expect(screen.getByRole('button', { name: 'Apply Category' })).toBeInTheDocument();
    openCategorize();
    expect(screen.queryByRole('button', { name: 'Apply Category' })).not.toBeInTheDocument();
  });

  it('reveals income/expense buttons when Type is chosen', () => {
    render(<BulkActionsPanel {...baseProps} />);
    fireEvent.click(screen.getByRole('button', { name: /Type/ }));
    fireEvent.click(screen.getByRole('button', { name: /Mark as Income/ }));
    expect(baseProps.onBulkUpdateType).toHaveBeenCalledWith(true);
    fireEvent.click(screen.getByRole('button', { name: /Mark as Expense/ }));
    expect(baseProps.onBulkUpdateType).toHaveBeenCalledWith(false);
  });

  it('requires a holiday to be chosen before assigning', () => {
    render(<BulkActionsPanel {...baseProps} holidays={HOLIDAYS} />);
    fireEvent.click(screen.getByRole('button', { name: /Holiday/ }));
    const apply = screen.getByRole('button', { name: 'Assign Holiday' });
    expect(apply).toBeDisabled();

    fireEvent.change(screen.getByLabelText('Holiday'), { target: { value: '7' } });
    fireEvent.click(apply);
    expect(baseProps.onBulkAssignHoliday).toHaveBeenCalledWith(7);
  });

  it('assigns null when "Remove from holiday" is chosen', () => {
    render(<BulkActionsPanel {...baseProps} holidays={HOLIDAYS} />);
    fireEvent.click(screen.getByRole('button', { name: /Holiday/ }));
    fireEvent.change(screen.getByLabelText('Holiday'), { target: { value: 'none' } });
    fireEvent.click(screen.getByRole('button', { name: 'Assign Holiday' }));
    expect(baseProps.onBulkAssignHoliday).toHaveBeenCalledWith(null);
  });

  it('calls onClearSelection when the clear button is clicked', () => {
    render(<BulkActionsPanel {...baseProps} />);
    fireEvent.click(screen.getByRole('button', { name: 'Clear selection' }));
    expect(baseProps.onClearSelection).toHaveBeenCalledOnce();
  });

  it('Escape closes an open drawer first, then clears the selection', () => {
    render(<BulkActionsPanel {...baseProps} />);
    openCategorize();
    fireEvent.keyDown(document.body, { key: 'Escape' });
    expect(screen.queryByRole('button', { name: 'Apply Category' })).not.toBeInTheDocument();
    expect(baseProps.onClearSelection).not.toHaveBeenCalled();

    fireEvent.keyDown(document.body, { key: 'Escape' });
    expect(baseProps.onClearSelection).toHaveBeenCalledOnce();
  });

  it('disables controls while an update is running', () => {
    render(<BulkActionsPanel {...baseProps} bulkUpdating={true} />);
    expect(screen.getByRole('button', { name: /Delete/ })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Clear selection' })).toBeDisabled();
  });

  it('filters category options as the user types', () => {
    render(<BulkActionsPanel {...baseProps} />);
    openCategorize();
    const combobox = screen.getByRole('combobox', { name: 'Category' });
    fireEvent.focus(combobox);
    fireEvent.change(combobox, { target: { value: 'Grocer' } });
    expect(screen.getByRole('option', { name: /Groceries/ })).toBeInTheDocument();
    expect(screen.queryByRole('option', { name: /Transport/ })).not.toBeInTheDocument();
  });

  it('calls setBulkCategory when a category option is picked', () => {
    render(<BulkActionsPanel {...baseProps} />);
    openCategorize();
    fireEvent.focus(screen.getByRole('combobox', { name: 'Category' }));
    fireEvent.mouseDown(screen.getByRole('option', { name: /Groceries/ }));
    expect(baseProps.setBulkCategory).toHaveBeenCalledWith('11');
  });
});
