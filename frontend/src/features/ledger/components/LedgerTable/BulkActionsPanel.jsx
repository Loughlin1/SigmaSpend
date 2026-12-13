// src/features/ledger/components/LedgerTable/BulkActionsPanel.jsx
//
// Floating action bar shown while transactions are selected. Every action is one click
// away; actions that need a choice (category, holiday, type) open a small drawer above
// the bar with an explicit Apply, so nothing is changed by accident.
import { useEffect, useRef, useState } from 'react';
import CategoryPicker from '../../../../components/ui/CategoryPicker/CategoryPicker';
import '../../../../styles/bulkActions.css';

const ACTION_CATEGORIZE = 'categorize';
const ACTION_TYPE       = 'type';
const ACTION_HOLIDAY    = 'holiday';

// Value the bulk category picker uses for "Uncategorized", so it can be told apart
// from "nothing chosen yet" ('').
export const BULK_UNCATEGORIZED = 'none';
const HOLIDAY_UNLINK = 'none';

const formatGBP = (n) => `£${n.toLocaleString('en-GB', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

export default function BulkActionsPanel({
  selectedCount,
  selectedTotals = { spent: 0, received: 0 },
  bulkCategory,
  setBulkCategory,
  bulkUpdating,
  onBulkCategorize,
  onBulkDelete,
  onBulkUpdateType,
  onBulkReclassify,
  onBulkExport,
  onBulkAssignHoliday,
  onClearSelection,
  categories,
  holidays = [],
}) {
  const [activeAction, setActiveAction] = useState('');
  const [bulkHolidayId, setBulkHolidayId] = useState('');
  const barRef = useRef(null);

  const clearAll = () => {
    setActiveAction('');
    setBulkHolidayId('');
    onClearSelection();
  };

  // Escape closes the open drawer, or clears the selection when no drawer is open.
  // Only when focus is on the page itself or inside this bar, so it never fights
  // with modals, the category picker or text inputs elsewhere.
  useEffect(() => {
    if (selectedCount === 0) return undefined;
    const handler = (e) => {
      if (e.key !== 'Escape' || e.defaultPrevented || bulkUpdating) return;
      const inBar = barRef.current?.contains(e.target);
      if (!inBar && e.target !== document.body) return;
      if (activeAction) setActiveAction('');
      else onClearSelection();
    };
    document.addEventListener('keydown', handler);
    return () => document.removeEventListener('keydown', handler);
  }, [selectedCount, activeAction, bulkUpdating, onClearSelection]);

  if (selectedCount === 0) return null;

  const toggleAction = (action) => setActiveAction(prev => (prev === action ? '' : action));

  const drawerButton = (action, icon, label) => (
    <button
      type="button"
      className={`bulk-bar__btn${activeAction === action ? ' bulk-bar__btn--active' : ''}`}
      aria-expanded={activeAction === action}
      onClick={() => toggleAction(action)}
      disabled={bulkUpdating}
    >
      <span aria-hidden="true">{icon}</span> {label}
    </button>
  );

  const renderDrawer = () => {
    switch (activeAction) {
      case ACTION_CATEGORIZE:
        return (
          <>
            <span className="bulk-bar__drawer-label">Set category to</span>
            <CategoryPicker
              compact
              value={bulkCategory}
              onChange={setBulkCategory}
              categories={categories}
              uncategorizedValue={BULK_UNCATEGORIZED}
              placeholder="Choose a category…"
              disabled={bulkUpdating}
              style={{ width: '260px' }}
            />
            <button
              type="button"
              onClick={onBulkCategorize}
              className="bulk-bar__apply"
              disabled={bulkUpdating || bulkCategory === ''}
            >
              {bulkUpdating ? 'Updating...' : 'Apply Category'}
            </button>
          </>
        );

      case ACTION_TYPE:
        return (
          <>
            <span className="bulk-bar__drawer-label">Mark as</span>
            <button type="button" onClick={() => onBulkUpdateType(false)} className="bulk-bar__apply bulk-bar__apply--dark" disabled={bulkUpdating}>
              {bulkUpdating ? 'Updating...' : 'Mark as Expense'}
            </button>
            <button type="button" onClick={() => onBulkUpdateType(true)} className="bulk-bar__apply bulk-bar__apply--green" disabled={bulkUpdating}>
              {bulkUpdating ? 'Updating...' : 'Mark as Income'}
            </button>
          </>
        );

      case ACTION_HOLIDAY:
        return (
          <>
            <span className="bulk-bar__drawer-label">Assign to</span>
            <select
              aria-label="Holiday"
              value={bulkHolidayId}
              onChange={e => setBulkHolidayId(e.target.value)}
              className="bulk-bar__select"
              disabled={bulkUpdating}
            >
              <option value="">Choose a holiday…</option>
              {holidays.map(h => (
                <option key={h.id} value={h.id}>
                  {h.flag || '✈️'} {h.name}{h.destination ? ` · ${h.destination}` : ''}
                </option>
              ))}
              <option value={HOLIDAY_UNLINK}>— Remove from holiday</option>
            </select>
            <button
              type="button"
              onClick={() => onBulkAssignHoliday(bulkHolidayId === HOLIDAY_UNLINK ? null : parseInt(bulkHolidayId, 10))}
              className="bulk-bar__apply"
              disabled={bulkUpdating || bulkHolidayId === ''}
            >
              {bulkUpdating ? 'Updating...' : 'Assign Holiday'}
            </button>
          </>
        );

      default:
        return null;
    }
  };

  const { spent, received } = selectedTotals;

  return (
    <div ref={barRef} className="bulk-bar" role="region" aria-label="Bulk actions">
      {activeAction && (
        <div className="bulk-bar__drawer">
          {renderDrawer()}
          <button type="button" className="bulk-bar__drawer-cancel" onClick={() => setActiveAction('')} disabled={bulkUpdating}>
            Cancel
          </button>
        </div>
      )}

      <div className="bulk-bar__main">
        <div className="bulk-bar__summary">
          <span className="bulk-bar__count">
            <strong>{selectedCount}</strong> transaction{selectedCount !== 1 ? 's' : ''} selected
          </span>
          {(spent > 0 || received > 0) && (
            <span className="bulk-bar__totals">
              {spent > 0 && <span>{formatGBP(spent)} out</span>}
              {spent > 0 && received > 0 && <span aria-hidden="true"> · </span>}
              {received > 0 && <span className="bulk-bar__totals-in">{formatGBP(received)} in</span>}
            </span>
          )}
        </div>

        <div className="bulk-bar__actions" role="toolbar" aria-label="Actions for selected transactions">
          {drawerButton(ACTION_CATEGORIZE, '🏷️', 'Categorize')}
          {holidays.length > 0 && drawerButton(ACTION_HOLIDAY, '✈️', 'Holiday')}
          {drawerButton(ACTION_TYPE, '⇄', 'Type')}
          <button type="button" className="bulk-bar__btn" onClick={onBulkReclassify} disabled={bulkUpdating} title="Apply automation rules to the selected uncategorised transactions (already-categorised ones are left unchanged)">
            <span aria-hidden="true">⚡</span> {bulkUpdating ? 'Working...' : 'Re-run Rules'}
          </button>
          <button type="button" className="bulk-bar__btn" onClick={onBulkExport} disabled={bulkUpdating}>
            <span aria-hidden="true">⬇</span> Export CSV
          </button>
          <button type="button" className="bulk-bar__btn bulk-bar__btn--danger" onClick={onBulkDelete} disabled={bulkUpdating}>
            <span aria-hidden="true">🗑️</span> Delete
          </button>
        </div>

        <button
          type="button"
          className="bulk-bar__clear"
          onClick={clearAll}
          disabled={bulkUpdating}
          aria-label="Clear selection"
          title="Clear selection (Esc)"
        >
          ✕
        </button>
      </div>
    </div>
  );
}
