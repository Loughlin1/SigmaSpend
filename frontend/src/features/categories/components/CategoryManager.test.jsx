import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import CategoryManager from './CategoryManager';
import { categoryApi } from '../../../api/client';

vi.mock('../../../api/client', () => ({ categoryApi: { usage: vi.fn(), transactions: vi.fn() } }));

const CATEGORIES = [
  { id: 1, name: 'Groceries', icon: '🛒', parent_id: null, subcategories: [{ id: 3, name: 'Supermarket', parent_id: 1, subcategories: [] }] },
  { id: 2, name: 'Transport', parent_id: null, subcategories: [] },
];

const TRANSACTIONS = [
  { id: 8, date: '2026-09-04', description: 'TESCO STORES', amount: 1234.5, is_income: false, is_part: false, category_name: 'Supermarket' },
  { id: 7, date: '2026-09-01', description: 'REFUND', amount: 4, is_income: true, is_part: true, category_name: 'Groceries' },
];

beforeEach(() => {
  vi.clearAllMocks();
  categoryApi.transactions.mockResolvedValue([]);
});

describe('CategoryManager', () => {
  it('lists main categories with their subcategories', () => {
    render(<CategoryManager categories={CATEGORIES} onCreateCategory={vi.fn()} />);
    const row = screen.getByText('Groceries').closest('tr');
    expect(within(row).getByText('Supermarket')).toBeInTheDocument();
    expect(within(screen.getByText('Transport').closest('tr')).getByText('None')).toBeInTheDocument();
  });

  it('adds a subcategory under the row it was started from', async () => {
    const onCreateCategory = vi.fn().mockResolvedValue();
    render(<CategoryManager categories={CATEGORIES} onCreateCategory={onCreateCategory} />);
    fireEvent.click(screen.getByRole('button', { name: 'Add a subcategory to Transport' }));
    const dialog = screen.getByRole('dialog', { name: 'Add a subcategory to Transport' });
    fireEvent.change(within(dialog).getByLabelText('Name'), { target: { value: 'Trains' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Add subcategory' }));
    await waitFor(() => expect(onCreateCategory).toHaveBeenCalledWith('Trains', 2));
    expect(await screen.findByText('Added Trains under Transport.')).toBeInTheDocument();
  });

  it('adds a main category and asks for a name first', async () => {
    const onCreateCategory = vi.fn().mockResolvedValue();
    render(<CategoryManager categories={CATEGORIES} onCreateCategory={onCreateCategory} />);
    fireEvent.click(screen.getByRole('button', { name: '+ Add category' }));
    const dialog = screen.getByRole('dialog', { name: 'Add a category' });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Add category' }));
    expect(await within(dialog).findByText('Give the category a name')).toBeInTheDocument();
    fireEvent.change(within(dialog).getByLabelText('Name'), { target: { value: 'Utilities' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Add category' }));
    await waitFor(() => expect(onCreateCategory).toHaveBeenCalledWith('Utilities', null));
  });

  it('shows an empty state with a way to add the first category', () => {
    render(<CategoryManager categories={[]} onCreateCategory={vi.fn()} />);
    expect(screen.getByText('No categories yet')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '+ Add category' })).toBeInTheDocument();
  });
});

describe('editing a category', () => {
  const open = (name, props = {}) => {
    render(<CategoryManager categories={CATEGORIES} {...props} />);
    fireEvent.click(screen.getByRole('button', { name: `Edit ${name}` }));
    return within(screen.getByRole('dialog', { name: `Edit ${name}` }));
  };

  it('saves a new name, icon and parent', async () => {
    const onUpdateCategory = vi.fn().mockResolvedValue({ name: 'Trains' });
    const dialog = open('Supermarket', { onUpdateCategory });
    expect(dialog.getByLabelText('Name')).toHaveValue('Supermarket');
    expect(dialog.getByLabelText('Sits under')).toHaveValue('1');
    fireEvent.change(dialog.getByLabelText('Name'), { target: { value: ' trains ' } });
    fireEvent.change(dialog.getByLabelText('Icon (optional)'), { target: { value: '🚆' } });
    fireEvent.change(dialog.getByLabelText('Sits under'), { target: { value: '2' } });
    fireEvent.click(dialog.getByRole('button', { name: 'Save changes' }));
    await waitFor(() => expect(onUpdateCategory).toHaveBeenCalledWith(3, { name: 'trains', icon: '🚆', parent_id: 2 }));
    expect(await screen.findByText('Saved Trains.')).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('lists the transactions filed there', async () => {
    categoryApi.transactions.mockResolvedValue(TRANSACTIONS);
    const dialog = open('Groceries');
    const rows = within(await dialog.findByRole('list', { name: '2 transactions filed here' })).getAllByRole('listitem');
    expect(rows[0]).toHaveTextContent('TESCO STORES4 Sept 2026 · Supermarket£1,234.50');
    expect(rows[1]).toHaveTextContent('REFUND1 Sept 2026 · Groceries · part of a split+£4.00');
    expect(categoryApi.transactions).toHaveBeenCalledWith(1);
  });

  it('keeps a category with subcategories as a main one, and never offers itself as a parent', () => {
    const dialog = open('Groceries');
    expect(dialog.getByLabelText('Sits under')).toBeDisabled();
    expect(dialog.queryByRole('option', { name: /Groceries/ })).not.toBeInTheDocument();
  });

  it('shows why it could not be saved', async () => {
    const onUpdateCategory = vi.fn().mockRejectedValue({ response: { data: { detail: 'Name taken.' } } });
    const dialog = open('Transport', { onUpdateCategory });
    fireEvent.click(dialog.getByRole('button', { name: 'Save changes' }));
    expect(await dialog.findByText('Name taken.')).toBeInTheDocument();
  });
});

describe('deleting a category', () => {
  const NOTHING = { transactions: 0, rules: 0, budgets: 0, subcategories: 0, counted_as: [] };

  const open = (name, usage) => {
    if (usage) categoryApi.usage.mockResolvedValue({ ...NOTHING, ...usage });
    const onDeleteCategory = vi.fn().mockResolvedValue();
    render(<CategoryManager categories={CATEGORIES} onDeleteCategory={onDeleteCategory} />);
    fireEvent.click(screen.getByRole('button', { name: `Delete ${name}` }));
    return { onDeleteCategory, dialog: within(screen.getByRole('dialog', { name: `Delete ${name}?` })) };
  };

  it('says what a main category takes with it, and leaves its transactions uncategorised by default', async () => {
    const { dialog, onDeleteCategory } = open('Groceries', { transactions: 12, rules: 1, budgets: 2, subcategories: 1, counted_as: ['pay'] });
    expect(await dialog.findByText(/Used by 12 transactions and 1 rule\./)).toHaveTextContent(
      'Its subcategory Supermarket will be deleted too. Used by 12 transactions and 1 rule. 2 budgets will be removed. It will stop counting as pay on the Pay page. This can’t be undone.'
    );
    expect(dialog.getByText('The transactions become uncategorised. The rules are deleted.')).toBeInTheDocument();
    fireEvent.click(dialog.getByRole('button', { name: 'Delete category' }));
    await waitFor(() => expect(onDeleteCategory).toHaveBeenCalledWith(1, null));
    expect(await screen.findByText('Deleted Groceries.')).toBeInTheDocument();
  });

  it('moves a subcategory’s transactions to its main category by default', async () => {
    const { dialog, onDeleteCategory } = open('Supermarket', { transactions: 3 });
    await dialog.findByText('They move to the category you chose.');
    fireEvent.click(dialog.getByRole('button', { name: 'Delete subcategory' }));
    await waitFor(() => expect(onDeleteCategory).toHaveBeenCalledWith(3, 1));
  });

  it('lists the transactions it affects', async () => {
    categoryApi.transactions.mockResolvedValue(TRANSACTIONS);
    const { dialog } = open('Groceries', { transactions: 2 });
    expect(await dialog.findByRole('list', { name: '2 transactions filed here' })).toHaveTextContent('TESCO STORES');
  });

  it('does not ask where to move things when nothing uses it', async () => {
    const { dialog, onDeleteCategory } = open('Supermarket', {});
    await dialog.findByText(/No transactions or rules use it/);
    expect(dialog.queryByRole('combobox')).not.toBeInTheDocument();
    fireEvent.click(dialog.getByRole('button', { name: 'Delete subcategory' }));
    await waitFor(() => expect(onDeleteCategory).toHaveBeenCalledWith(3, null));
  });

  it('will not delete when it could not check what uses the category', async () => {
    categoryApi.usage.mockRejectedValue(new Error('offline'));
    const { dialog, onDeleteCategory } = open('Transport');
    await dialog.findByText(/Couldn’t check what uses this category/);
    fireEvent.click(dialog.getByRole('button', { name: 'Delete category' }));
    expect(onDeleteCategory).not.toHaveBeenCalled();
  });
});
