import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import RuleManager from './RuleManager';
import { rulesApi } from '../../../../api/client';

vi.mock('../../../../api/client', () => ({
  rulesApi: { preview: vi.fn() },
}));

const CATEGORIES = [
  { id: 1, name: 'Groceries', parent_id: null, subcategories: [] },
  { id: 2, name: 'Eating out', parent_id: null, subcategories: [] },
];

const RULES = [
  { id: 10, keyword: 'tesco', match_field: 'description', category_id: 1, category: { id: 1, name: 'Groceries', icon: '🛒' } },
  { id: 11, keyword: 'pret', match_field: 'description', category_id: 2, category: { id: 2, name: 'Eating out' } },
];

const renderManager = (props = {}) => {
  const handlers = {
    fetchRules: vi.fn().mockResolvedValue(),
    onCreateRule: vi.fn().mockResolvedValue({ applied_count: 0 }),
    onUpdateRule: vi.fn().mockResolvedValue(),
    onDeleteRule: vi.fn().mockResolvedValue(),
  };
  render(
    <RuleManager
      rules={RULES}
      categories={CATEGORIES}
      pagination={{ page: 1, pages: 1, total: 2 }}
      {...handlers}
      {...props}
    />,
  );
  return handlers;
};

describe('RuleManager', () => {
  it('shows a subcategory’s own icon, or its parent’s', () => {
    renderManager({
      categories: [{ id: 1, name: 'Food', icon: '🍔', subcategories: [
        { id: 3, name: 'Lunches' }, { id: 4, name: 'Coffee', icon: '☕' },
      ] }],
      rules: [
        { id: 10, keyword: 'pret', category_id: 3, category: { id: 3, name: 'Lunches', icon: null } },
        { id: 11, keyword: 'costa', category_id: 4, category: { id: 4, name: 'Coffee', icon: '☕' } },
      ],
    });
    return waitFor(() => {
      expect(screen.getByText('Lunches')).toHaveTextContent('🍔 Lunches');
      expect(screen.getByText('Coffee')).toHaveTextContent('☕ Coffee');
    });
  });

  beforeEach(() => {
    vi.clearAllMocks();
    rulesApi.preview.mockResolvedValue({ match_count: 4, uncategorised_count: 1, duplicate: false });
  });

  it('lists rules with their keyword, field and category', async () => {
    const { fetchRules } = renderManager();
    await waitFor(() => expect(fetchRules).toHaveBeenCalledWith('', 1));
    const row = screen.getByText('tesco').closest('tr');
    expect(within(row).getByText('Groceries')).toBeInTheDocument();
    expect(within(row).getByText('description')).toBeInTheDocument();
    expect(await screen.findByText('2 rules')).toBeInTheDocument();
  });

  it('edits a rule in a dialog and saves it', async () => {
    const { onUpdateRule, fetchRules } = renderManager();
    fireEvent.click(await screen.findByRole('button', { name: 'Edit the tesco rule' }));
    const dialog = screen.getByRole('dialog', { name: 'Edit rule' });
    fireEvent.change(within(dialog).getByLabelText('When the transaction contains'), { target: { value: 'Tesco Express' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Notes' }));
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save changes' }));

    await waitFor(() => expect(onUpdateRule).toHaveBeenCalledWith(10, { keyword: 'tesco express', match_field: 'notes', category_id: 1 }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(fetchRules).toHaveBeenLastCalledWith('', 1);
    expect(screen.getByText('Saved the “tesco express” rule.')).toBeInTheDocument();
  });

  it('asks before deleting a rule', async () => {
    const { onDeleteRule } = renderManager();
    fireEvent.click(await screen.findByRole('button', { name: 'Delete the pret rule' }));
    expect(screen.getByText('Delete the “pret” rule?')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Delete rule' }));
    await waitFor(() => expect(onDeleteRule).toHaveBeenCalledWith(11));
  });

  it('won’t add a rule without a keyword and category', async () => {
    const { onCreateRule } = renderManager();
    fireEvent.click(screen.getByRole('button', { name: '+ Add rule' }));
    fireEvent.click(screen.getByRole('button', { name: 'Add rule' }));
    expect(await screen.findByText('Enter a word or phrase to look for')).toBeInTheDocument();
    expect(screen.getByText('Choose the category to file matches under')).toBeInTheDocument();
    expect(onCreateRule).not.toHaveBeenCalled();
  });

  it('shows an empty state when there are no rules at all', async () => {
    renderManager({ rules: [], pagination: { page: 1, pages: 1, total: 0 } });
    expect(await screen.findByText('No rules yet')).toBeInTheDocument();
  });
});
