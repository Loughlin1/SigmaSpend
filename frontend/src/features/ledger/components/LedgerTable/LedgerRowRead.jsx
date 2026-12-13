// src/features/ledger/components/LedgerTable/LedgerRowRead.jsx

import { formatTransactionDate, getGoogleCalendarDayUrl, getGmailReceiptSearchUrl } from '../../../../utils/calendarUtils';

function parseDMY(str) {
  if (!str) return null;
  const [d, m, y] = str.split('/');
  return new Date(`${y}-${m}-${d}`);
}

export default function LedgerRowRead({
  expense,
  isChecked,
  onSelectRow,
  displayAccountName,
  fullAccountName,
  displayCategory,
  onStartEdit,
  onDelete,
  onRowClick,
  rowPadding = '0.75rem 1rem',
  holidays = [],
}) {
  const tdStyle = { fontSize: '0.85rem', padding: rowPadding, cursor: onRowClick ? 'pointer' : 'default' };

  // Clicking anywhere on the row opens the detail sidebar, except on controls
  // (checkbox, links, buttons) that have their own behaviour.
  const handleRowClick = (e) => {
    if (!onRowClick) return;
    if (e.target.closest('input, button, a, select, label, .ledger-row__select')) return;
    onRowClick(expense);
  };

  // The checkbox cell is a generous click target; shift-click selects a range.
  const handleSelectCellClick = (e) => {
    if (e.target.tagName === 'INPUT') return; // the checkbox handles its own click
    onSelectRow(e.shiftKey);
  };

  // Find a holiday whose date range covers this expense, only if not already assigned
  const expDate = parseDMY(expense.date);
  const suggestedHoliday = !expense.holiday_id && expDate
    ? holidays.find(h => {
        if (!h.start_date || !h.end_date) return false;
        const start = new Date(h.start_date);
        const end = new Date(h.end_date);
        return expDate >= start && expDate <= end;
      })
    : null;
  const assignedHoliday = expense.holiday_id ? holidays.find(h => h.id === expense.holiday_id) : null;

  return (
    <tr
      className={`ledger-row${isChecked ? ' ledger-row--selected' : ''}`}
      onClick={handleRowClick}
      aria-selected={isChecked}
    >
      <td
        className="ledger-row__select"
        style={{ textAlign: 'center', verticalAlign: 'middle', padding: rowPadding, cursor: 'pointer' }}
        onClick={handleSelectCellClick}
      >
        <input
          type="checkbox"
          checked={isChecked}
          aria-label={`Select ${expense.description || 'transaction'}`}
          onChange={() => {}}
          onClick={(e) => onSelectRow(e.shiftKey)}
        />
      </td>
      <td className="ledger-table-date" style={tdStyle}>
        <span>{formatTransactionDate(expense.date)}</span>
        <a
          href={getGoogleCalendarDayUrl(expense.date)}
          target="_blank"
          rel="noopener noreferrer"
          className="calendar-icon-btn"
          title="View in Google Calendar"
          style={{ marginLeft: '6px', textDecoration: 'none' }}
        >
          📅
        </a>
        <a
          href={getGmailReceiptSearchUrl(expense.date, expense.description)}
          target="_blank"
          rel="noopener noreferrer"
          className="calendar-icon-btn"
          title="Search Gmail for receipts"
          style={{ marginLeft: '4px', textDecoration: 'none' }}
        >
          ✉️
        </a>
      </td>
      <td
        style={{ ...tdStyle, textDecoration: 'underline dotted', textDecorationColor: '#cbd5e0' }}
        title="Click to view details"
      >
        {expense.description}
        {expense.holiday_name && (
          <span title={expense.holiday_name} style={{ marginLeft: '0.4rem', fontSize: '0.72rem', background: '#ebf8ff', color: '#2b6cb0', borderRadius: '4px', padding: '0.1rem 0.35rem', fontWeight: 500, whiteSpace: 'nowrap' }}>
            {assignedHoliday?.flag || '✈️'} {expense.holiday_name}
          </span>
        )}
        {suggestedHoliday && (
          <span
            title={`Date falls within "${suggestedHoliday.name}" — click to assign`}
            style={{ marginLeft: '0.4rem', fontSize: '0.72rem', background: '#fffff0', color: '#b7791f', border: '1px dashed #f6e05e', borderRadius: '4px', padding: '0.1rem 0.35rem', fontWeight: 500, whiteSpace: 'nowrap', cursor: 'pointer' }}
          >
            {suggestedHoliday.flag || '✈️'} {suggestedHoliday.name}?
          </span>
        )}
      </td>
      <td style={tdStyle} title={fullAccountName}>{displayAccountName}</td>
      <td style={tdStyle}>{displayCategory.icon} {displayCategory.name}</td>
      <td style={tdStyle}>{expense.notes || <span style={{ color: '#ccc' }}>—</span>}</td>
      <td style={tdStyle}>
        <span className={`ledger-type-pill ledger-type-pill--${expense.is_income ? 'income' : 'expense'}`}>
          {expense.is_income ? 'Income' : 'Expense'}
        </span>
      </td>
      <td
        className="ledger-table-amount"
        style={{ ...tdStyle, textAlign: 'right', fontVariantNumeric: 'tabular-nums', color: expense.is_income ? '#276749' : '#2d3748', fontWeight: expense.is_income ? 600 : 400 }}
      >
        {expense.is_income ? '+' : ''}£{Number(expense.amount).toLocaleString('en-GB', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
      </td>
      <td style={{ textAlign: 'center', verticalAlign: 'middle', padding: rowPadding }}>
        <div style={{ display: 'flex', gap: '0.25rem', justifyContent: 'center', fontSize: '0.85rem' }}>
          <button type="button" onClick={onStartEdit} className="inlineButton table-icon-btn" title="Edit Transaction">✏️</button>
          <button type="button" onClick={() => onDelete && onDelete(expense.id)} className="inlineButton table-icon-btn table-icon-btn--delete" style={{ background: '#fff5f5', color: '#c53030', borderColor: '#fed7d7' }} title="Delete Transaction">🗑️</button>
        </div>
      </td>
    </tr>
  );
}
