import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import TransactionPanel from './TransactionPanel';
import { rulesApi } from '../../../api/client';


// The rule preview waits 300ms after typing; allow for a busy test run.
const PREVIEW_WAIT = { timeout: 4000 };
vi.mock('../../../api/client', () => ({
  rulesApi: { preview: vi.fn() },
  transfersApi: { match: vi.fn().mockResolvedValue({ status: null, other: null, options: [] }) },
  expenseApi: { getAll: vi.fn().mockResolvedValue({ items: [], total_count: 0 }) },
}));

const CATEGORIES = [{ id: 7, name: 'Activities', icon: '🎟️', subcategories: [] }];

const EXPENSE = {
  id: 5,
  date: '03/08/2026',
  description: 'Edinburgh Castle tickets',
  amount: 1800,
  is_income: false,
  account_id: 1,
  category_id: null,
  holiday_id: null,
  notes: '',
  transaction_hash: 'abcdef1234567890',
};
const ACCOUNTS = { 1: 'Current Account' };
const HOLIDAYS = [{ id: 3, name: 'Edinburgh Weekend', flag: '🏴', start_date: '01/08/2026', end_date: '04/08/2026' }];

function renderPanel(props = {}) {
  const handlers = {
    onClose: vi.fn(), onEdit: vi.fn(), onCancelEdit: vi.fn(),
    onSave: vi.fn().mockResolvedValue(undefined), onDelete: vi.fn().mockResolvedValue(undefined),
  };
  render(
    <TransactionPanel expense={EXPENSE} accountNameMap={ACCOUNTS} holidays={HOLIDAYS} {...handlers} {...props} />,
  );
  return handlers;
}

describe('TransactionPanel', () => {
  describe('view', () => {
    it('shows the amount with a thousands separator and the full date', () => {
      renderPanel();
      expect(screen.getByText('£1,800.00')).toBeInTheDocument();
      expect(screen.getByText('Monday, 3 August 2026')).toBeInTheDocument();
      expect(screen.getByText('Current Account')).toBeInTheDocument();
    });

    it('points out a holiday the transaction falls within, whatever its category', () => {
      renderPanel();
      expect(screen.getByText(/dated during 🏴 Edinburgh Weekend/)).toBeInTheDocument();
    });

    it('asks before deleting', async () => {
      const { onDelete } = renderPanel();
      fireEvent.click(screen.getByRole('button', { name: 'Delete transaction' }));
      expect(onDelete).not.toHaveBeenCalled();
      fireEvent.click(screen.getByRole('button', { name: 'Delete' }));
      await waitFor(() => expect(onDelete).toHaveBeenCalledWith(5));
    });

    it('closes on Escape and steps with the arrow keys', () => {
      const onPrev = vi.fn();
      const onNext = vi.fn();
      const { onClose } = renderPanel({ onPrev, onNext, position: { index: 1, total: 3 } });
      expect(screen.getByText('2 of 3')).toBeInTheDocument();
      fireEvent.keyDown(document, { key: 'ArrowRight' });
      fireEvent.keyDown(document, { key: 'k' });
      expect(onNext).toHaveBeenCalledTimes(1);
      expect(onPrev).toHaveBeenCalledTimes(1);
      fireEvent.keyDown(document, { key: 'Escape' });
      expect(onClose).toHaveBeenCalled();
    });
  });

  describe('edit', () => {
    it('offers the overlapping holiday and saves it', async () => {
      const { onSave } = renderPanel({ mode: 'edit' });
      expect(screen.getByText(/Dated during 🏴 Edinburgh Weekend/)).toBeInTheDocument();
      fireEvent.click(screen.getByRole('button', { name: 'Add it' }));
      fireEvent.click(screen.getByRole('button', { name: 'Save changes' }));
      await waitFor(() => expect(onSave).toHaveBeenCalledWith(
        expect.objectContaining({ holiday_id: 3, date: '2026-08-03', amount: 1800 }),
        { rule: null },
      ));
    });

    it('disables Save until something changes', () => {
      renderPanel({ mode: 'edit' });
      expect(screen.getByRole('button', { name: 'Save changes' })).toBeDisabled();
    });

    it('asks before throwing away unsaved changes', () => {
      const { onCancelEdit } = renderPanel({ mode: 'edit' });
      fireEvent.change(screen.getByRole('textbox', { name: 'Description' }), { target: { value: 'Castle' } });
      fireEvent.keyDown(document, { key: 'Escape' });
      expect(onCancelEdit).not.toHaveBeenCalled();
      expect(screen.getByText('Discard your changes?')).toBeInTheDocument();
      fireEvent.click(screen.getByRole('button', { name: 'Discard' }));
      expect(onCancelEdit).toHaveBeenCalled();
    });

    it('shows an error from the server and stays open', async () => {
      const onSave = vi.fn().mockRejectedValue({ response: { data: { detail: 'Account not found' } } });
      renderPanel({ mode: 'edit', onSave });
      fireEvent.change(screen.getByRole('spinbutton', { name: 'Amount (£)' }), { target: { value: '12' } });
      fireEvent.click(screen.getByRole('button', { name: 'Save changes' }));
      expect(await screen.findByRole('alert')).toHaveTextContent('Account not found');
    });
  });

  describe('create', () => {
    it('validates before adding, and defaults to the only account', async () => {
      const { onSave } = renderPanel({ mode: 'create', expense: null });
      expect(screen.getByRole('combobox', { name: 'Account' })).toHaveValue('1');
      fireEvent.click(screen.getByRole('button', { name: 'Add transaction' }));
      expect(screen.getByText('Add a description')).toBeInTheDocument();
      expect(screen.getByText('Enter an amount above zero')).toBeInTheDocument();
      expect(onSave).not.toHaveBeenCalled();

      fireEvent.change(screen.getByRole('textbox', { name: 'Description' }), { target: { value: 'Window cleaner' } });
      fireEvent.change(screen.getByRole('spinbutton', { name: 'Amount (£)' }), { target: { value: '15' } });
      fireEvent.click(screen.getByRole('radio', { name: 'Income' }));
      fireEvent.click(screen.getByRole('button', { name: 'Add transaction' }));
      await waitFor(() => expect(onSave).toHaveBeenCalledWith(
        expect.objectContaining({ description: 'Window cleaner', amount: 15, is_income: true, account_id: 1, holiday_id: null }),
        { rule: null },
      ));
    });
  });

  describe('make a rule', () => {
    const PREVIEW = {
      keyword: 'edinburgh castle tickets', match_count: 3, uncategorised_count: 2,
      same_category_count: 1, other_category_count: 0, duplicate: false,
      examples: [{ id: 9, date: '01/08/2026', description: 'Edinburgh Castle Entry', category_name: null }],
    };
    const categorised = { ...EXPENSE, category_id: 7 };

    it('suggests a keyword, previews matches and sends the rule with the save', async () => {
      rulesApi.preview.mockResolvedValue(PREVIEW);
      const { onSave } = renderPanel({ mode: 'edit', expense: categorised, categories: CATEGORIES });
      fireEvent.click(screen.getByRole('checkbox', { name: 'Make a rule for transactions like this' }));

      expect(screen.getByRole('textbox', { name: 'Rule keyword' })).toHaveValue('edinburgh castle tickets');
      expect(await screen.findByText(/1 already filed there, 2 uncategorised/, {}, PREVIEW_WAIT)).toBeInTheDocument();
      expect(rulesApi.preview).toHaveBeenCalledWith(
        { keyword: 'edinburgh castle tickets', match_field: 'description', category_id: '7' },
        expect.anything(),
      );
      const apply = screen.getByRole('checkbox', { name: /Also file the 2 uncategorised transactions/ });
      expect(apply).toBeChecked();

      // Only the rule changed, so the button says what will happen.
      fireEvent.click(screen.getByRole('button', { name: 'Create rule' }));
      await waitFor(() => expect(onSave).toHaveBeenCalledWith(expect.objectContaining({ category_id: 7 }), {
        rule: { keyword: 'edinburgh castle tickets', match_field: 'description', category_id: 7, apply_to_uncategorised: true },
      }));
    });

    it('re-checks matches when the keyword is edited', async () => {
      rulesApi.preview.mockResolvedValue(PREVIEW);
      renderPanel({ mode: 'edit', expense: categorised, categories: CATEGORIES, startWithRule: true });
      await screen.findByText(/1 already filed there/, {}, PREVIEW_WAIT);
      fireEvent.change(screen.getByRole('textbox', { name: 'Rule keyword' }), { target: { value: 'castle' } });
      await waitFor(() => expect(rulesApi.preview).toHaveBeenLastCalledWith(
        expect.objectContaining({ keyword: 'castle' }), expect.anything(),
      ), PREVIEW_WAIT);
    });

    it('blocks a duplicate or too-short keyword', async () => {
      rulesApi.preview.mockResolvedValue({ ...PREVIEW, duplicate: true });
      renderPanel({ mode: 'edit', expense: categorised, categories: CATEGORIES, startWithRule: true });
      expect(await screen.findByText('A rule for “edinburgh castle tickets” already exists', {}, PREVIEW_WAIT)).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Create rule' })).toBeDisabled();

      fireEvent.change(screen.getByRole('textbox', { name: 'Rule keyword' }), { target: { value: 'ed' } });
      expect(screen.getByText('Use at least 3 characters')).toBeInTheDocument();
    });

    it('offers "Make a rule" from the view for a categorised transaction', () => {
      const { onEdit } = renderPanel({ expense: categorised, categories: CATEGORIES });
      fireEvent.click(screen.getByRole('button', { name: 'Make a rule' }));
      expect(onEdit).toHaveBeenCalledWith({ withRule: true });
    });
  });
});
