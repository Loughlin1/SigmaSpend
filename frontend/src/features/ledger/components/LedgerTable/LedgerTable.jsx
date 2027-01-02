// src/features/ledger/components/LedgerTable/LedgerTable.jsx
import { useCallback, useMemo, useState } from 'react';
import { expenseApi, suggestionsApi } from '../../../../api/client';
import BulkActionsPanel, { BULK_UNCATEGORIZED } from './BulkActionsPanel';
import LedgerRowRead from './LedgerRowRead';
import ChecksBar from './ChecksBar';
import TransfersBar from './TransfersBar';
import SuggestionsBar from './SuggestionsBar';
import ConfirmationModal from '../../../../components/ui/ConfirmationModal';
import CustomModal from '../../../../components/ui/CustomModal';
import Toast from '../../../../components/ui/Toast';
import { downloadCsv } from '../../../../utils/csv';
import { getCategoryDisplay } from '../../../../utils/formatters';
import { PAGE_SIZES } from '../../hooks/useExpenseFilters';
import { categoryLabel } from '../../utils/splits';
import { changePayload, formatMoney } from '../../utils/ledgerFormat';
import { suggestionPicks } from '../../utils/suggestions';

import '../../../../styles/lists.css';
import '../../../../styles/forms.css';

const EMPTY_LIST = [];
const DENSITY_KEY = 'sigmaspend.ledger.density';

const plural = (n, word = 'transaction') => `${n} ${word}${n !== 1 ? 's' : ''}`;
// Added to a bulk action's message when some of the selection was split, and so left alone.
const splitNote = (n) => (n > 0 ? ` ${n} split or linked ${n === 1 ? 'transaction was' : 'transactions were'} left unchanged.` : '');

function readStoredDensity() {
  try {
    return window.localStorage.getItem(DENSITY_KEY) === 'comfortable' ? 'comfortable' : 'compact';
  } catch {
    return 'compact';
  }
}

export default function LedgerTable({
  expenses = EMPTY_LIST,
  accountNameMap = {},
  categories = [],
  holidays = [],
  onExpenseSaved,
  onDelete,
  onBulkUpdateSuccess,
  onRowClick,
  onEditRow,
  page = 1,
  limit = 50,
  totalCount = 0,
  totals = null,
  onPageChange,
  onLimitChange,
  loading = false,
  hasActiveFilters = false,
  onClearFilters,
  sortDate = 'desc',
  onSortDateChange,
  suggestions = null, // { pending, confident, uncategorised, confident_from }
  findingSuggestions = false,
  onFindSuggestions,
  showingSuggested = false,
  onToggleSuggested,
  checks = null, // { flagged }
  checking = false,
  onRunChecks,
  showingFlagged = false,
  onToggleFlagged,
  transfers = null, // { unmatched, likely }
  viewingTransfers = false,
  showingUnmatched = false,
  onToggleUnmatched,
  onCheckTransfers,
}) {
  const [selectedIds, setSelectedIds] = useState([]);
  const [bulkCategory, setBulkCategory] = useState("");
  const [bulkUpdating, setBulkUpdating] = useState(false);
  const [deleteTargetId, setDeleteTargetId] = useState(null);
  const [bulkDeletePending, setBulkDeletePending] = useState(false);
  const [density, setDensityState] = useState(readStoredDensity);
  const [toast, setToast] = useState(null);
  const [answering, setAnswering] = useState(false); // a suggestion is being accepted or rejected
  const [errorModal, setErrorModal] = useState({ isOpen: false, title: '', message: '' });
  const [anchorIndex, setAnchorIndex] = useState(null); // last clicked row, for shift-click ranges

  // When the visible rows change (new page, new filters, refresh after a bulk action),
  // drop any selected ids that are no longer on screen, so bulk actions never touch
  // rows the user can't see.
  const [prevExpenses, setPrevExpenses] = useState(expenses);
  if (expenses !== prevExpenses) {
    setPrevExpenses(expenses);
    const visible = new Set(expenses.map(e => e.id));
    setSelectedIds(prev => (prev.some(id => !visible.has(id)) ? prev.filter(id => visible.has(id)) : prev));
    setAnchorIndex(null);
  }

  const setDensity = (d) => {
    setDensityState(d);
    try { window.localStorage.setItem(DENSITY_KEY, d); } catch { /* storage unavailable */ }
  };

  const selectedSet = useMemo(() => new Set(selectedIds), [selectedIds]);
  const selectedExpenses = useMemo(() => expenses.filter(e => selectedSet.has(e.id)), [expenses, selectedSet]);
  const selectedTotals = useMemo(() => selectedExpenses.reduce((acc, e) => {
    const amt = Math.abs(Number(e.amount) || 0);
    if (e.is_income) acc.received += amt; else acc.spent += amt;
    return acc;
  }, { spent: 0, received: 0 }), [selectedExpenses]);

  const allSelected = expenses.length > 0 && selectedExpenses.length === expenses.length;
  const someSelected = selectedExpenses.length > 0 && !allSelected;

  const showToast = (message, variant = 'success', action = null) => setToast({ message, variant, action, id: Date.now() });
  const dismissToast = useCallback(() => setToast(null), []);

  const triggerErrorModal = (title, message) => {
    setErrorModal({ isOpen: true, title, message });
  };

  const clearSelection = useCallback(() => {
    setSelectedIds([]);
    setAnchorIndex(null);
  }, []);

  const handleSelectAll = () => {
    setSelectedIds(allSelected ? [] : expenses.map(exp => exp.id));
    setAnchorIndex(null);
  };

  // Shift-click selects (or deselects) the whole range from the last clicked row.
  const handleSelectRow = (id, index, shiftKey) => {
    const anchor = anchorIndex;
    if (shiftKey && anchor !== null && anchor !== index) {
      const [from, to] = anchor < index ? [anchor, index] : [index, anchor];
      const rangeIds = expenses.slice(from, to + 1).map(e => e.id);
      const shouldSelect = !selectedSet.has(id);
      setSelectedIds(prev => {
        const next = new Set(prev);
        rangeIds.forEach(rid => (shouldSelect ? next.add(rid) : next.delete(rid)));
        return [...next];
      });
    } else {
      setSelectedIds(prev => prev.includes(id) ? prev.filter(item => item !== id) : [...prev, id]);
    }
    setAnchorIndex(index);
  };

  const finishBulkSuccess = async (message) => {
    showToast(message);
    clearSelection();
    setBulkCategory("");
    if (typeof onBulkUpdateSuccess === 'function') await onBulkUpdateSuccess();
  };

  const runBulk = async (action, successMessage, errorTitle, errorMessage) => {
    if (!selectedIds.length) return;
    setBulkUpdating(true);
    try {
      const result = await action();
      await finishBulkSuccess(typeof successMessage === 'function' ? successMessage(result) : successMessage);
    } catch (err) {
      console.error(`[SigmaSpend UI] ${errorTitle}:`, err);
      const detail = err?.response?.data?.detail;
      triggerErrorModal(errorTitle, typeof detail === 'string' ? detail : errorMessage);
    } finally {
      setBulkUpdating(false);
    }
  };

  const handleBulkCategorize = () => {
    if (bulkCategory === '') return;
    const catId = bulkCategory === BULK_UNCATEGORIZED ? null : parseInt(bulkCategory, 10);
    const label = catId === null ? 'Uncategorized' : getCategoryDisplay(catId, categories).name;
    return runBulk(
      () => expenseApi.bulkClassify(selectedIds, catId),
      (r) => `Set ${plural(r?.updated ?? selectedIds.length)} to ${label}.${splitNote(r?.split_skipped)}`,
      'Bulk Classification Failed',
      'Could not apply batch categories.',
    );
  };

  const handleBulkDeleteConfirm = () => {
    setBulkDeletePending(false);
    return runBulk(
      () => expenseApi.bulkDelete(selectedIds),
      `Deleted ${plural(selectedIds.length)}.`,
      'Bulk Delete Failed',
      'Could not delete selected transactions.',
    );
  };

  const handleBulkUpdateType = (isIncome) => runBulk(
    () => expenseApi.bulkUpdateType(selectedIds, isIncome),
    `Marked ${plural(selectedIds.length)} as ${isIncome ? 'Income' : 'Expense'}.`,
    'Bulk Update Failed',
    'Could not update transaction types.',
  );

  const handleBulkReclassify = () => runBulk(
    () => expenseApi.bulkReclassify(selectedIds),
    (result) => {
      // Rules only fill in uncategorised rows; anything already categorised is left alone.
      const updated = result?.updated ?? 0;
      const noMatch = result?.no_match ?? 0;
      const skipped = result?.skipped ?? 0;
      const parts = [`${plural(updated)} categorised`];
      if (noMatch > 0) parts.push(`${noMatch} still uncategorised (no rule matched)`);
      if (skipped > 0) parts.push(`${skipped} already categorised and left unchanged`);
      return `Re-ran automation rules: ${parts.join(', ')}.`;
    },
    'Re-classification Failed',
    'Could not re-run automation rules.',
  );

  const handleBulkAssignHoliday = (holidayId) => {
    const label = holidayId
      ? holidays.find(h => h.id === holidayId)?.name || 'holiday'
      : null;
    return runBulk(
      () => expenseApi.bulkAssignHoliday(selectedIds, holidayId),
      (r) => {
        const count = plural(r?.updated ?? selectedIds.length);
        return (label ? `Assigned ${count} to ${label}.` : `Removed ${count} from their holiday.`) + splitNote(r?.split_skipped);
      },
      'Holiday Assignment Failed',
      'Could not assign the selected transactions to this holiday.',
    );
  };

  const handleBulkExport = () => {
    if (!selectedExpenses.length) return;
    const headers = ['ID', 'Date', 'Description', 'Amount', 'Type', 'Category', 'Notes', 'Account', 'Holiday'];
    const rows = selectedExpenses.map(e => [
      e.id,
      e.date,
      e.description,
      e.amount,
      e.is_income ? 'Income' : 'Expense',
      e.splits?.length > 1
        ? e.splits.map(s => `${categoryLabel(s.category_path)}: ${Number(s.amount).toFixed(2)}`).join('; ')
        : e.category_metadata?.full_path || 'Uncategorized',
      e.notes,
      accountNameMap[e.account_id] || e.account_id,
      e.holiday_name,
    ]);
    downloadCsv(`sigmaspend_export_${new Date().toISOString().slice(0, 10)}`, headers, rows);
    showToast(`Exported ${plural(selectedExpenses.length)} to CSV.`);
  };

  // Change one row's category or holiday straight from its chip, with Undo in the toast.
  const saveFields = (expense, fields) => onExpenseSaved({ id: expense.id, ...changePayload(expense, fields) });

  const handleQuickCategorize = async (expense, categoryId) => {
    const previous = expense.category_id ?? null;
    const name = categoryId === null ? 'Uncategorised' : getCategoryDisplay(categoryId, categories).name;
    try {
      await saveFields(expense, { category_id: categoryId });
      showToast(`Moved “${expense.description}” to ${name}.`, 'success', {
        label: 'Undo',
        onClick: () => {
          saveFields(expense, { category_id: previous }).catch(() => showToast('Couldn’t undo that change.', 'danger'));
        },
      });
    } catch (err) {
      console.error('[SigmaSpend UI] Quick categorise failed:', err);
      showToast('Couldn’t change the category. Check the backend is running.', 'danger');
    }
  };

  const handleQuickAddHoliday = async (expense, holiday) => {
    try {
      await saveFields(expense, { holiday_id: holiday.id });
      showToast(`Added “${expense.description}” to ${holiday.name}.`, 'success', {
        label: 'Undo',
        onClick: () => {
          saveFields(expense, { holiday_id: null }).catch(() => showToast('Couldn’t undo that change.', 'danger'));
        },
      });
    } catch (err) {
      console.error('[SigmaSpend UI] Quick add to holiday failed:', err);
      showToast('Couldn’t add it to the holiday. Check the backend is running.', 'danger');
    }
  };

  const handleQuickRemoveHoliday = async (expense) => {
    const previous = expense.holiday_id;
    try {
      await saveFields(expense, { holiday_id: null });
      showToast(`Removed “${expense.description}” from ${expense.holiday_name}.`, 'success', {
        label: 'Undo',
        onClick: () => {
          saveFields(expense, { holiday_id: previous }).catch(() => showToast('Couldn’t undo that change.', 'danger'));
        },
      });
    } catch (err) {
      console.error('[SigmaSpend UI] Quick remove from holiday failed:', err);
      showToast('Couldn’t remove it from the holiday. Check the backend is running.', 'danger');
    }
  };

  const refreshRows = async () => { if (typeof onBulkUpdateSuccess === 'function') await onBulkUpdateSuccess(); };

  // Accept or reject suggested categories, with Undo in the toast.
  const answerSuggestions = async (rows, send, describe) => {
    if (answering || !rows.length) return;
    const picks = suggestionPicks(rows);
    setAnswering(true);
    try {
      const { updated } = await send(picks);
      await refreshRows();
      if (!updated) {
        showToast('That suggestion has changed since. The list is up to date now.', 'danger');
        return;
      }
      showToast(describe(updated), 'success', {
        label: 'Undo',
        onClick: async () => {
          try {
            await suggestionsApi.restore(picks);
            await refreshRows();
          } catch {
            showToast('Couldn’t undo that change.', 'danger');
          }
        },
      });
    } catch (err) {
      console.error('[SigmaSpend UI] Answering a suggestion failed:', err);
      showToast('Couldn’t save that. Check the backend is running.', 'danger');
    } finally {
      setAnswering(false);
    }
  };

  const suggestedName = (expense) => getCategoryDisplay(expense.suggestion.category_id, categories).name;

  const handleAcceptSuggestion = (expense) => answerSuggestions(
    [expense], suggestionsApi.accept, () => `Moved “${expense.description}” to ${suggestedName(expense)}.`,
  );

  const handleRejectSuggestion = (expense) => answerSuggestions(
    [expense],
    (picks) => suggestionsApi.reject(picks.map(p => p.expense_id)),
    () => `${suggestedName(expense)} won’t be suggested for “${expense.description}” again.`,
  );

  const confidentRows = suggestions
    ? expenses.filter(e => e.suggestion && e.suggestion.confidence >= suggestions.confident_from)
    : EMPTY_LIST;

  const handleAcceptConfident = () => answerSuggestions(
    confidentRows, suggestionsApi.accept, (n) => `Categorised ${plural(n)} as suggested.`,
  );

  const handleFindSuggestions = async () => {
    try {
      const { pending } = await onFindSuggestions();
      showToast(pending
        ? `Found suggestions for ${plural(pending)}.`
        : 'Nothing it’s sure enough about to suggest.');
    } catch (err) {
      const detail = err?.response?.data?.detail;
      showToast(typeof detail === 'string' ? detail : 'Couldn’t look for suggestions. Check the backend is running.', 'danger');
    }
  };

  const handleRunChecks = async () => {
    try {
      const { flagged, categories_checked: categoriesChecked } = await onRunChecks();
      showToast((flagged ? `Found ${plural(flagged)} worth checking.` : 'Nothing looks out of place in the last year.')
        + (categoriesChecked ? '' : ' There’s too little categorised yet to check categories.'));
    } catch {
      showToast('Couldn’t check your transactions. Check the backend is running.', 'danger');
    }
  };

  const handleConfirmDelete = async () => {
    if (deleteTargetId && typeof onDelete === 'function') {
      await onDelete(deleteTargetId);
    }
    setDeleteTargetId(null);
  };

  const rowPadding = density === 'compact' ? '0.45rem 0.6rem' : '0.75rem 0.8rem';
  const totalPages = Math.max(1, Math.ceil(totalCount / limit));
  const rangeStart = expenses.length ? (page - 1) * limit + 1 : 0;
  const rangeEnd = (page - 1) * limit + expenses.length;

  const pagerButton = (label, target, disabled, ariaLabel) => (
    <button
      type="button"
      onClick={() => !disabled && onPageChange?.(target)}
      disabled={disabled}
      className="inlineButton ledger-pager__btn"
      aria-label={ariaLabel}
    >
      {label}
    </button>
  );

  const paginationStrip = (top = false) => (
    <div className={`ledger-pagination-strip ${top ? 'ledger-pagination-strip--top' : 'ledger-pagination-strip--bottom'}`}>
      <div className="ledger-pagination-strip__count">
        {totalCount > 0 ? (
          <>Showing <strong>{rangeStart}–{rangeEnd}</strong> of <strong>{totalCount.toLocaleString('en-GB')}</strong></>
        ) : (
          <>No transactions</>
        )}
      </div>
      <div className="ledger-pagination-strip__controls">
        {top && (
          <div className="ledger-density" role="group" aria-label="Row density">
            {['compact', 'comfortable'].map((d) => (
              <button
                key={d}
                type="button"
                onClick={() => setDensity(d)}
                aria-pressed={density === d}
                className={`ledger-density__btn${density === d ? ' ledger-density__btn--active' : ''}`}
              >
                {d === 'compact' ? 'Compact' : 'Comfortable'}
              </button>
            ))}
          </div>
        )}
        <label className="ledger-pagination-strip__per-page">
          <span>Per page</span>
          <select value={limit} onChange={e => onLimitChange && onLimitChange(Number(e.target.value))}>
            {PAGE_SIZES.map(n => <option key={n} value={n}>{n}</option>)}
          </select>
        </label>
        <div className="ledger-pager">
          {pagerButton('«', 1, page <= 1, 'First page')}
          {pagerButton('‹', page - 1, page <= 1, 'Previous page')}
          <span className="ledger-pager__label">Page <strong>{page}</strong> of {totalPages}</span>
          {pagerButton('›', page + 1, page >= totalPages, 'Next page')}
          {pagerButton('»', totalPages, page >= totalPages, 'Last page')}
        </div>
      </div>
    </div>
  );

  const headerCheckboxRef = (el) => {
    if (el) el.indeterminate = someSelected;
  };

  const nextSort = sortDate === 'asc' ? 'desc' : 'asc';

  return (
    <div
      className={`ledger-table-container${loading ? ' ledger-table-container--loading' : ''}`}
      style={{ position: 'relative', paddingBottom: selectedIds.length ? '5rem' : undefined }}
      aria-busy={loading}
    >
      {totals && totalCount > 0 && (
        <dl className="ledger-summary" aria-label={`Totals for all ${plural(totalCount)} matching`}>
          <div className="ledger-summary__item">
            <dt>Money out</dt>
            <dd>{formatMoney(totals.expenses)}</dd>
          </div>
          <div className="ledger-summary__item ledger-summary__item--in">
            <dt>Money in</dt>
            <dd>{formatMoney(totals.income)}</dd>
          </div>
          <div className="ledger-summary__item">
            <dt>Net</dt>
            <dd>{formatMoney(totals.income - totals.expenses, { signed: true })}</dd>
          </div>
          <p className="ledger-summary__note">
            Across all {plural(totalCount)}{hasActiveFilters ? ' matching your filters' : ''}
            {totals.transfers > 0 && `, leaving out ${totals.transfers.toLocaleString('en-GB')} ${totals.transfers === 1 ? 'transfer' : 'transfers'} between your accounts (${formatMoney(totals.transfersAmount)})`}
          </p>
        </dl>
      )}

      <SuggestionsBar
        summary={suggestions}
        finding={findingSuggestions}
        busy={answering}
        confidentOnPage={confidentRows.length}
        showingOnly={showingSuggested}
        onFind={handleFindSuggestions}
        onToggleShow={onToggleSuggested}
        onAcceptConfident={handleAcceptConfident}
      />
      <ChecksBar
        summary={checks}
        checking={checking}
        showingOnly={showingFlagged}
        onRun={handleRunChecks}
        onToggleShow={onToggleFlagged}
        onCheckTransfers={onCheckTransfers}
      />
      <TransfersBar
        summary={transfers}
        viewingTransfers={viewingTransfers}
        showingOnly={showingUnmatched}
        onToggleShow={onToggleUnmatched}
        onCheck={onCheckTransfers}
      />

      {paginationStrip(true)}

      <table className={`table ledger-table-view ledger-table-view--${density}`}>
        <thead>
          <tr>
            <th style={{ width: '40px', textAlign: 'center', padding: rowPadding }}>
              <input
                ref={headerCheckboxRef}
                type="checkbox"
                aria-label={allSelected ? 'Deselect all on this page' : 'Select all on this page'}
                title={allSelected ? 'Deselect all on this page' : 'Select all on this page'}
                onChange={handleSelectAll}
                checked={allSelected}
                disabled={expenses.length === 0}
              />
            </th>
            <th
              style={{ width: '132px', padding: rowPadding }}
              aria-sort={sortDate === 'asc' ? 'ascending' : 'descending'}
            >
              {onSortDateChange ? (
                <button
                  type="button"
                  className="ledger-sort-btn"
                  onClick={() => onSortDateChange(nextSort)}
                  title={sortDate === 'asc' ? 'Oldest first — click for newest first' : 'Newest first — click for oldest first'}
                >
                  Date <span aria-hidden="true">{sortDate === 'asc' ? '↑' : '↓'}</span>
                </button>
              ) : 'Date'}
            </th>
            <th style={{ padding: rowPadding }}>Description</th>
            <th className="ledger-col-account" style={{ width: '14%', padding: rowPadding }}>Account</th>
            <th style={{ width: '22%', padding: rowPadding }}>Category</th>
            <th style={{ width: '12%', padding: rowPadding, textAlign: 'right' }}>Amount</th>
            <th style={{ width: '8%', padding: rowPadding }}><span className="visually-hidden">Actions</span></th>
          </tr>
        </thead>
        <tbody>
          {expenses.length === 0 && (
            <tr>
              <td colSpan={7} style={{ textAlign: 'center', padding: '3rem 1rem', color: '#718096' }}>
                {loading ? (
                  <div>Loading transactions…</div>
                ) : (
                  <>
                    <div style={{ fontSize: '2rem', marginBottom: '0.5rem' }}>🔍</div>
                    <div style={{ fontWeight: 500, marginBottom: '0.25rem' }}>No transactions found</div>
                    {hasActiveFilters ? (
                      <div style={{ fontSize: '0.85rem' }}>
                        Nothing matches the current filters.{' '}
                        {onClearFilters && (
                          <button type="button" className="ledger-link-btn" onClick={onClearFilters}>
                            Clear all filters
                          </button>
                        )}
                      </div>
                    ) : (
                      <div style={{ fontSize: '0.85rem' }}>Use “Import statement” in the sidebar, or add a transaction manually with “+”, to get started.</div>
                    )}
                  </>
                )}
              </td>
            </tr>
          )}
          {expenses.map((exp, index) => {
            return (
              <LedgerRowRead
                key={exp.id}
                expense={exp}
                isChecked={selectedSet.has(exp.id)}
                onSelectRow={(shiftKey) => handleSelectRow(exp.id, index, shiftKey)}
                rowPadding={rowPadding}
                accountName={accountNameMap[exp.account_id] || `Account ${exp.account_id}`}
                displayCategory={getCategoryDisplay(exp.splits?.length === 1 ? exp.splits[0].category_id : exp.category_id, categories)}
                onStartEdit={onEditRow}
                categories={categories}
                onQuickCategorize={onExpenseSaved ? handleQuickCategorize : undefined}
                onQuickAddHoliday={onExpenseSaved ? handleQuickAddHoliday : undefined}
                onQuickRemoveHoliday={onExpenseSaved ? handleQuickRemoveHoliday : undefined}
                suggestedCategory={exp.suggestion ? getCategoryDisplay(exp.suggestion.category_id, categories) : null}
                onAcceptSuggestion={handleAcceptSuggestion}
                onRejectSuggestion={handleRejectSuggestion}
                answeringSuggestion={answering}
                onDelete={setDeleteTargetId}
                onRowClick={onRowClick}
                holidays={holidays}
              />
            );
          })}
        </tbody>
      </table>

      {expenses.length > 0 && paginationStrip(false)}

      <BulkActionsPanel
        selectedCount={selectedExpenses.length}
        selectedTotals={selectedTotals}
        bulkCategory={bulkCategory}
        setBulkCategory={setBulkCategory}
        bulkUpdating={bulkUpdating}
        onBulkCategorize={handleBulkCategorize}
        onBulkDelete={() => setBulkDeletePending(true)}
        onBulkUpdateType={handleBulkUpdateType}
        onBulkReclassify={handleBulkReclassify}
        onBulkExport={handleBulkExport}
        onBulkAssignHoliday={handleBulkAssignHoliday}
        onClearSelection={clearSelection}
        categories={categories}
        holidays={holidays}
      />

      {/* Single-row delete confirmation */}
      <ConfirmationModal
        isOpen={deleteTargetId !== null}
        title="Delete Transaction"
        message="Are you sure you want to permanently delete this transaction record? This will alter your historical balances and aggregation summaries."
        onConfirm={handleConfirmDelete}
        onCancel={() => setDeleteTargetId(null)}
      />

      {/* Bulk delete confirmation */}
      <ConfirmationModal
        isOpen={bulkDeletePending}
        title={`Delete ${plural(selectedIds.length, 'Transaction')}`}
        message={`Are you sure you want to permanently delete ${selectedIds.length} selected transaction${selectedIds.length !== 1 ? 's' : ''}? This cannot be undone and will affect your historical totals.`}
        onConfirm={handleBulkDeleteConfirm}
        onCancel={() => setBulkDeletePending(false)}
      />

      <Toast
        key={toast?.id}
        message={toast?.message}
        variant={toast?.variant}
        action={toast?.action}
        duration={toast?.action ? 8000 : 4000}
        onDismiss={dismissToast}
      />

      <CustomModal
        isOpen={errorModal.isOpen}
        onClose={() => setErrorModal(prev => ({ ...prev, isOpen: false }))}
        title={errorModal.title}
        variant="danger"
        confirmText="Dismiss"
      >
        {errorModal.message}
      </CustomModal>
    </div>
  );
}
