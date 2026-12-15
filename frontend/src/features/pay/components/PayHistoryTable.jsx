// Every pay change, newest first, with what changed and the hourly pay it gives.
import { formatMoney } from '../../purchase-check/purchaseMath';
import { formatGBP, monthLabel } from '../../dashboard/utils/dashboard';
import { historyWithChanges, payFigures } from '../payUtils';

export default function PayHistoryTable({ periods, currentMonth, onEdit, onRemove }) {
  const rows = historyWithChanges(periods);
  if (rows.length === 0) return <p className="pay-empty">No pay saved yet. Add your current pay to get started.</p>;

  return (
    <div className="pay-table-wrap">
      <table className="pay-table">
        <thead>
          <tr>
            <th scope="col">From</th>
            <th scope="col" className="num">Take-home</th>
            <th scope="col" className="num">Change</th>
            <th scope="col" className="num">Before tax</th>
            <th scope="col" className="num">Hours</th>
            <th scope="col" className="num">Hourly after tax</th>
            <th scope="col"><span className="pay-sr-only">Actions</span></th>
          </tr>
        </thead>
        <tbody>
          {rows.map(p => {
            const f = payFigures(p);
            const label = monthLabel(p.month);
            return (
              <tr key={p.month}>
                <th scope="row">
                  {label}
                  {p.month > currentMonth && <span className="pay-table__tag">Upcoming</span>}
                </th>
                <td className="num">{formatGBP(f.net)}</td>
                <td className="num">
                  {p.netChange === null || p.netChange === 0
                    ? <span className="pay-table__muted">—</span>
                    : <span className={p.netChange > 0 ? 'pay-up' : 'pay-down'}>
                        <span aria-hidden="true">{p.netChange > 0 ? '▲ ' : '▼ '}</span>
                        {formatGBP(p.netChange, { signed: true })} ({Math.abs(p.netChangePct).toFixed(1)}%)
                      </span>}
                </td>
                <td className="num">{f.gross !== null ? formatGBP(f.gross) : <span className="pay-table__muted">—</span>}</td>
                <td className="num">{f.hours !== null ? f.hours : <span className="pay-table__muted">—</span>}</td>
                <td className="num">{f.hourlyNet !== null ? formatMoney(f.hourlyNet) : <span className="pay-table__muted">—</span>}</td>
                <td className="pay-table__actions">
                  <button type="button" className="inlineButton" onClick={() => onEdit(p)} aria-label={`Edit pay from ${label}`}>Edit</button>
                  <button type="button" className="inlineButton pay-table__remove" onClick={() => onRemove(p)} aria-label={`Remove pay from ${label}`}>Remove</button>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
