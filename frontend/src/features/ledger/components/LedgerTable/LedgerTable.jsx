// src/features/ledger/components/LedgerTable/LedgerTable.jsx
import { useCallback, useMemo, useState } from 'react';
import { expenseApi } from '../../../../api/client';
import BulkActionsPanel, { BULK_UNCATEGORIZED } from './BulkActionsPanel';
import LedgerRowEdit from './LedgerRowEdit';
import LedgerRowRead from './LedgerRowRead';
import ConfirmationModal from '../../../../components/ui/ConfirmationModal';
import CustomModal from '../../../../components/ui/CustomModal';
import Toast from '../../../../components/ui/Toast';
import { getAccountAbbreviation, getCategoryDisplay } from '../../../../utils/formatters';

import '../../../../styles/lists.css';
import '../../../../styles/forms.css';

const EMPTY_LIST = [];
const DENSITY_KEY = 'sigmaspend.ledger.density';

const plural = (n, word = 'transaction') => `${n} ${word}${n !== 1 ? 's' : ''}`;
const csvCell = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;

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
  onCreateRuleFromTransaction,
  onBulkUpdateSuccess,
  onRowClick,
  page = 1,
  limit = 50,
  totalCount = 0,
  onPageChange,
  onLimitChange,
  loading = false,
  hasActiveFilters = false,
  onClearFilters,
  sortDate = 'desc',
  onSortDateChange,
}) {
  const [editingId, setEditingId] = useState(null);
  const [selectedIds, setSelectedIds] = useState([]);
  const [bulkCategory, setBulkCategory] = useState("");
  const [bulkUpdating, setBulkUpdating] = useState(false);
  const [deleteTargetId, setDeleteTargetId] = useState(null);
  const [bulkDeletePending, setBulkDeletePending] = useState(false);
  const [density, setDensityState] = useState(readStoredDensity);
  const [toast, setToast] = useState(null);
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

  const showToast = (message, variant = 'success') => setToast({ message, variant, id: Date.now() });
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
      triggerErrorModal(errorTitle, errorMessage);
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
      `Set ${plural(selectedIds.length)} to ${label}.`,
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
      label ? `Assigned ${plural(selectedIds.length)} to ${label}.` : `Removed ${plural(selectedIds.length)} from their holiday.`,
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
      csvCell(e.description),
      e.amount,
      e.is_income ? 'Income' : 'Expense',
      csvCell(e.category_metadata?.full_path || 'Uncategorized'),
      csvCell(e.notes),
      csvCell(accountNameMap[e.account_id] || e.account_id),
      csvCell(e.holiday_name),
    ]);
    const csv = [headers.join(','), ...rows.map(r => r.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `sigmaspend_export_${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    showToast(`Exported ${plural(selectedExpenses.length)} to CSV.`);
  };

  const handleRowSave = async (payload) => {
    try {
      if (typeof onExpenseSaved === 'function') await onExpenseSaved(payload);
      setEditingId(null);
    } catch (err) {
      console.error("[SigmaSpend UI] Network thread halted inside handleRowSave:", err);
      triggerErrorModal(
        "Save Interrupted",
        "Could not save transaction modifications. Please check your local network connections and verify the backend service port."
      );
    }
  };

  const handleConfirmDelete = async () => {
    if (deleteTargetId && typeof onDelete === 'function') {
      await onDelete(deleteTargetId);
    }
    setDeleteTargetId(null);
  };

  const rowPadding = density === 'compact' ? '0.3rem 0.6rem' : '0.75rem 1rem';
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
          <>No records</>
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
            <option value={25}>25</option>
            <option value={50}>50</option>
            <option value={100}>100</option>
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
      {paginationStrip(true)}

      <table className="table ledger-table-view" style={{ width: '100%', fontSize: density === 'compact' ? '0.82rem' : '0.875rem' }}>
        <thead>
          <tr>
            <th style={{ width: '4%', textAlign: 'center', padding: rowPadding }}>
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
              style={{ width: '10%', padding: rowPadding }}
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
            <th style={{ width: '20%', padding: rowPadding }}>Description</th>
            <th style={{ width: '9%', padding: rowPadding }}>Account</th>
            <th style={{ width: '14%', padding: rowPadding }}>Category</th>
            <th style={{ width: '16%', padding: rowPadding }}>Notes</th>
            <th style={{ width: '8%', padding: rowPadding }}>Type</th>
            <th style={{ width: '11%', padding: rowPadding, textAlign: 'right' }}>Amount</th>
            <th style={{ width: '7%', textAlign: 'center', padding: rowPadding }}>Actions</th>
          </tr>
        </thead>
        <tbody>
          {expenses.length === 0 && (
            <tr>
              <td colSpan={9} style={{ textAlign: 'center', padding: '3rem 1rem', color: '#718096' }}>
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
            if (editingId === exp.id) {
              return (
                <LedgerRowEdit
                  key={exp.id}
                  expense={exp}
                  accountNameMap={accountNameMap}
                  categories={categories}
                  onSave={handleRowSave}
                  onCancel={() => setEditingId(null)}
                  onCreateRuleFromTransaction={onCreateRuleFromTransaction}
                  rowPadding={rowPadding}
                />
              );
            }

            return (
              <LedgerRowRead
                key={exp.id}
                expense={exp}
                isChecked={selectedSet.has(exp.id)}
                onSelectRow={(shiftKey) => handleSelectRow(exp.id, index, shiftKey)}
                rowPadding={rowPadding}
                displayAccountName={getAccountAbbreviation(accountNameMap[exp.account_id] || exp.account_id)}
                fullAccountName={accountNameMap[exp.account_id]}
                displayCategory={getCategoryDisplay(exp.category_id, categories)}
                onStartEdit={() => setEditingId(exp.id)}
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
