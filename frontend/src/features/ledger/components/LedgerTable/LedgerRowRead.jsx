// src/features/ledger/components/LedgerTable/LedgerRowRead.jsx
import { useState } from 'react';
import CategoryPicker from '../../../../components/ui/CategoryPicker/CategoryPicker';
import { formatLedgerDate, formatMoney, parseLedgerDate, toIsoDate } from '../../utils/ledgerFormat';
import { categoryLabel, paidBackPence, toPence } from '../../utils/splits';
import { confidencePercent } from '../../utils/suggestions';
import { flagLabel } from '../../utils/flags';

export default function LedgerRowRead({
  expense,
  isChecked,
  onSelectRow,
  accountName,
  displayCategory,
  onStartEdit,
  onDelete,
  onRowClick,
  rowPadding = '0.75rem 1rem',
  holidays = [],
  categories = [],
  onQuickCategorize,        // (expense, categoryId|null) => void
  onQuickAddHoliday,        // (expense, holiday) => void
  onQuickRemoveHoliday,     // (expense) => void
  suggestedCategory = null, // { name, icon } of expense.suggestion
  onAcceptSuggestion,       // (expense) => void
  onRejectSuggestion,       // (expense) => void
  answeringSuggestion = false,
}) {
  const tdStyle = { padding: rowPadding };
  const [pickingCategory, setPickingCategory] = useState(false);

  // Clicking anywhere on the row opens the detail sidebar, except on controls
  // (checkbox, links, buttons) that have their own behaviour.
  const handleRowClick = (e) => {
    if (!onRowClick) return;
    if (e.target.closest('input, button, a, select, label, .ledger-row__select')) return;
    onRowClick(expense);
  };

  // Enter on a focused row opens it too.
  const handleRowKeyDown = (e) => {
    if (e.key === 'Enter' && e.target === e.currentTarget && onRowClick) onRowClick(expense);
  };

  // The checkbox cell is a generous click target; shift-click selects a range.
  const handleSelectCellClick = (e) => {
    if (e.target.tagName === 'INPUT') return; // the checkbox handles its own click
    onSelectRow(e.shiftKey);
  };

  // Suggest a holiday whose dates cover this transaction, if it isn't assigned to one.
  const expDate = parseLedgerDate(expense.date);
  const splits = expense.splits ?? [];
  const suggestedHoliday = !expense.holiday_id && !splits.length && expDate
    ? holidays.find(h => {
        if (!h.start_date || !h.end_date) return false;
        const start = parseLedgerDate(h.start_date);
        const end = parseLedgerDate(h.end_date);
        return start && end && expDate >= start && expDate <= end;
      })
    : null;
  const assignedHoliday = expense.holiday_id ? holidays.find(h => h.id === expense.holiday_id) : null;

  const date = formatLedgerDate(expense.date);
  const paidBack = paidBackPence(expense);
  const isUncategorised = splits.length === 1 ? !splits[0].category_id : !expense.category_id;
  const label = expense.description || 'transaction';

  return (
    <tr
      className={`ledger-row${isChecked ? ' ledger-row--selected' : ''}`}
      onClick={handleRowClick}
      onKeyDown={handleRowKeyDown}
      tabIndex={onRowClick ? 0 : undefined}
      aria-selected={isChecked}
    >
      <td className="ledger-row__select" style={tdStyle} onClick={handleSelectCellClick}>
        <input
          type="checkbox"
          checked={isChecked}
          aria-label={`Select ${label}`}
          onChange={() => {}}
          onClick={(e) => onSelectRow(e.shiftKey)}
        />
      </td>

      <td className="ledger-cell-date" style={tdStyle}>
        <time dateTime={expDate ? toIsoDate(expDate) : undefined} title={date.full}>{date.short}</time>
      </td>

      <td className="ledger-cell-desc" style={tdStyle}>
        <div className="ledger-cell-desc__main">
          <span className="ledger-cell-desc__text" title={expense.description}>{expense.description}</span>
          {expense.holiday_name && (
            <span className="ledger-tag ledger-tag--holiday" title={`Part of ${expense.holiday_name}`}>
              <span className="ledger-tag__name">{assignedHoliday?.flag || '✈️'} {expense.holiday_name}</span>
              {/* A split transaction's holidays belong to its parts, so they change in the edit form. */}
              {onQuickRemoveHoliday && !splits.length && (
                <button
                  type="button"
                  className="ledger-tag__remove"
                  title={`Remove from ${expense.holiday_name}`}
                  aria-label={`Remove ${label} from ${expense.holiday_name}`}
                  onClick={() => onQuickRemoveHoliday(expense)}
                >
                  ×
                </button>
              )}
            </span>
          )}
          {expense.flags?.map(flag => (
            <span key={flag.id} className="ledger-tag ledger-tag--check" title={`${flag.reason}. Click for more`}>
              {flagLabel(flag.kind)}
            </span>
          ))}
          {paidBack > 0 && (
            <span className="ledger-tag ledger-tag--paid-back">
              {paidBack >= toPence(expense.amount) ? 'Paid back' : `${formatMoney(paidBack / 100)} paid back`}
            </span>
          )}
          {suggestedHoliday && (
            <button
              type="button"
              className="ledger-tag ledger-tag--suggested"
              title={`Dated during ${suggestedHoliday.name}. Click to add it to this holiday`}
              aria-label={`Add ${label} to ${suggestedHoliday.name}`}
              onClick={() => onQuickAddHoliday?.(expense, suggestedHoliday)}
              disabled={!onQuickAddHoliday}
            >
              <span aria-hidden="true">+ </span>{suggestedHoliday.flag || '✈️'} {suggestedHoliday.name}?
            </button>
          )}
        </div>
        {splits.length > 0 && (
          <div className="ledger-cell-desc__notes">
            {splits.map(s => [
              splits.length > 1 && formatMoney(s.amount),
              s.repays ? `pays back ${s.repays.description}` : categoryLabel(s.category_path),
            ].filter(Boolean).join(' ')).join(' · ').replace(/^p/, 'P')}
          </div>
        )}
        {expense.notes && <div className="ledger-cell-desc__notes" title={expense.notes}>{expense.notes}</div>}
      </td>

      <td className="ledger-cell-account" style={tdStyle} title={accountName}>{accountName}</td>

      <td className="ledger-cell-category" style={tdStyle}>
        {splits.length > 0 ? (
          <button
            type="button"
            className={`ledger-cat ledger-cat--button${splits.length === 1 && isUncategorised ? ' ledger-cat--none' : ''}`}
            title={`${splits.map(s => categoryLabel(s.category_path)).join(', ')}. Click to edit`}
            aria-label={`${splits.length > 1 ? `Split into ${splits.length} parts` : `Category: ${displayCategory.name}`}. Edit ${label}`}
            onClick={() => onStartEdit?.(expense)}
          >
            {splits.length > 1 ? `Split in ${splits.length}` : (
              <>{!isUncategorised && <span aria-hidden="true">{displayCategory.icon} </span>}{displayCategory.name}</>
            )}
          </button>
        ) : pickingCategory ? (
          <CategoryPicker
            categories={categories}
            value={expense.category_id != null ? String(expense.category_id) : ''}
            onChange={(val) => {
              setPickingCategory(false);
              const next = val ? Number(val) : null;
              if (next !== (expense.category_id ?? null)) onQuickCategorize(expense, next);
            }}
            onDismiss={() => setPickingCategory(false)}
            autoFocus
            compact
            ariaLabel={`Category for ${label}`}
            placeholder="Uncategorised"
          />
        ) : expense.suggestion && suggestedCategory ? (
          <div className="ledger-suggestion">
            <button
              type="button"
              className="ledger-suggestion__accept"
              title={`Suggested: ${suggestedCategory.name}, ${confidencePercent(expense.suggestion.confidence)} sure. Click to accept`}
              aria-label={`Accept ${suggestedCategory.name} for ${label}, ${confidencePercent(expense.suggestion.confidence)} sure`}
              onClick={() => onAcceptSuggestion?.(expense)}
              disabled={answeringSuggestion}
            >
              <span className="ledger-suggestion__name"><span aria-hidden="true">{suggestedCategory.icon} </span>{suggestedCategory.name}?</span>
              <span className="ledger-suggestion__sure">{confidencePercent(expense.suggestion.confidence)}</span>
            </button>
            <button
              type="button"
              className="ledger-suggestion__other"
              title="Not this category"
              aria-label={`Reject ${suggestedCategory.name} for ${label}`}
              onClick={() => onRejectSuggestion?.(expense)}
              disabled={answeringSuggestion}
            >
              ×
            </button>
            {onQuickCategorize && (
              <button
                type="button"
                className="ledger-suggestion__other"
                title="Choose another category"
                aria-label={`Choose another category for ${label}`}
                onClick={() => setPickingCategory(true)}
              >
                ▾
              </button>
            )}
          </div>
        ) : (
          <button
            type="button"
            className={`ledger-cat ledger-cat--button${isUncategorised ? ' ledger-cat--none' : ''}`}
            title={`${expense.category_metadata?.full_path || displayCategory.name}. Click to change`}
            aria-label={`Category: ${displayCategory.name}. Change category for ${label}`}
            onClick={() => onQuickCategorize && setPickingCategory(true)}
            disabled={!onQuickCategorize}
          >
            {!isUncategorised && <span aria-hidden="true">{displayCategory.icon} </span>}
            {displayCategory.name}
            {onQuickCategorize && <span className="ledger-cat__caret" aria-hidden="true">▾</span>}
          </button>
        )}
      </td>

      <td className={`ledger-cell-amount${expense.is_income ? ' ledger-cell-amount--income' : ''}`} style={tdStyle}>
        <span className="visually-hidden">{expense.is_income ? 'Income' : 'Expense'}: </span>
        {expense.is_income ? '+' : ''}{formatMoney(expense.amount)}
      </td>

      <td className="ledger-cell-actions" style={tdStyle}>
        <div className="ledger-row__actions">
          <button type="button" onClick={() => onStartEdit?.(expense)} className="ledger-row__action" title="Edit" aria-label={`Edit ${label}`}>
            ✏️
          </button>
          <button
            type="button"
            onClick={() => onDelete && onDelete(expense.id)}
            className="ledger-row__action ledger-row__action--delete"
            title="Delete"
            aria-label={`Delete ${label}`}
          >
            🗑️
          </button>
        </div>
      </td>
    </tr>
  );
}
