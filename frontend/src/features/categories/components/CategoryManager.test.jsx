import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import CategoryManager from './CategoryManager';

const CATEGORIES = [
  { id: 1, name: 'Groceries', icon: '🛒', subcategories: [{ id: 3, name: 'Supermarket' }] },
  { id: 2, name: 'Transport', subcategories: [] },
];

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
