// One trip: when and where, what it cost, and what the money went on.
import { useEffect, useState } from 'react';
import { holidaysApi } from '../../../api/client';
import { formatGBP } from '../../dashboard/utils/dashboard';
import { daysBetween, formatTripDates, nights, tripBreakdown, tripTiming } from '../holidayUtils';

const SHOWN = 5;
const money = (v) => formatGBP(v, { decimals: 2 });

function TimingBadge({ holiday, today }) {
  const timing = tripTiming(holiday, today);
  if (timing === 'current') return <span className="trip-badge trip-badge--now">Happening now</span>;
  if (timing !== 'upcoming') return null;
  const days = daysBetween(today, holiday.start_date);
  return <span className="trip-badge">{days === 1 ? 'Tomorrow' : `In ${days} days`}</span>;
}

function Breakdown({ items, total }) {
  const [all, setAll] = useState(false);
  const shown = all ? items : items.slice(0, SHOWN);
  const max = items[0]?.value || 1;
  return (
    <>
      <ul className="trip-breakdown" aria-label="Spending by category">
        {shown.map(item => (
          <li key={item.key} className="trip-breakdown__row">
            <span className="trip-breakdown__name">
              {item.parentName && <span className="trip-breakdown__parent">{item.parentName} › </span>}
              {item.name}
            </span>
            <span className="trip-breakdown__amount">{money(item.value)}</span>
            <span className="trip-breakdown__bar" aria-hidden="true">
              <span style={{ width: `${(item.value / max) * 100}%` }} />
            </span>
            <span className="trip-breakdown__share">{total > 0 ? `${Math.round((item.value / total) * 100)}%` : ''}</span>
          </li>
        ))}
      </ul>
      {items.length > SHOWN && (
        <button type="button" className="link-button trip-breakdown__more" onClick={() => setAll(a => !a)} aria-expanded={all}>
          {all ? 'Show fewer' : `Show ${items.length - SHOWN} more`}
        </button>
      )}
    </>
  );
}

export default function TripCard({ holiday, today, onOpenTransactions, onExport, onEdit, onDelete }) {
  const spend = Number(holiday.total_spend) || 0;
  const count = holiday.expense_count || 0;
  const linked = count > 0 || spend !== 0;
  const [summary, setSummary] = useState({ for: null, rows: null, error: false });
  const loadKey = `${holiday.id}|${count}|${spend}`;

  useEffect(() => {
    if (!linked) return undefined;
    let live = true;
    holidaysApi.getSummary(holiday.id)
      .then(rows => { if (live) setSummary({ for: loadKey, rows: rows ?? [], error: false }); })
      .catch(() => { if (live) setSummary({ for: loadKey, rows: [], error: true }); });
    return () => { live = false; };
  }, [holiday.id, linked, loadKey]);

  const loaded = summary.for === loadKey;
  const items = loaded ? tripBreakdown(summary.rows) : [];
  const n = nights(holiday.start_date, holiday.end_date);
  const dates = formatTripDates(holiday.start_date, holiday.end_date);
  const timing = tripTiming(holiday, today);

  return (
    <article className="trip-card" aria-labelledby={`trip-${holiday.id}`}>
      <header className="trip-card__header">
        <span className="trip-card__flag" aria-hidden="true">{holiday.flag || '✈️'}</span>
        <div className="trip-card__title">
          <h3 id={`trip-${holiday.id}`}>{holiday.name}</h3>
          <p className="trip-card__meta">
            {[holiday.destination, dates, n === 0 ? 'Day trip' : n ? `${n} ${n === 1 ? 'night' : 'nights'}` : null]
              .filter(Boolean).join(' · ') || 'No dates yet'}
          </p>
          <TimingBadge holiday={holiday} today={today} />
        </div>
        <div className="trip-card__total">
          {spend < 0 ? (
            <>
              <span className="trip-card__amount trip-card__amount--back">{money(-spend)}</span>
              <span className="trip-card__sub">more paid back than spent</span>
            </>
          ) : (
            <>
              <span className="trip-card__amount">{money(spend)}</span>
              {spend > 0 && n > 0 && <span className="trip-card__sub">{money(spend / n)} a night</span>}
            </>
          )}
        </div>
      </header>

      {holiday.notes && <p className="trip-card__notes">{holiday.notes}</p>}

      <div className="trip-card__body">
        {!linked ? (
          <p className="trip-card__empty">
            {timing === 'upcoming'
              ? 'Nothing linked yet. Bookings you make for this trip can be linked from the Transactions page.'
              : 'No transactions linked to this trip yet.'}
          </p>
        ) : !loaded ? (
          <p className="trip-card__empty">Loading spending…</p>
        ) : summary.error ? (
          <p className="trip-card__empty" role="alert">Couldn’t load this trip’s spending.</p>
        ) : items.length === 0 ? (
          <p className="trip-card__empty">Everything spent on this trip has been paid back.</p>
        ) : (
          <Breakdown items={items} total={items.reduce((s, i) => s + i.value, 0)} />
        )}
      </div>

      <footer className="trip-card__footer">
        <span className="trip-card__links">
          {linked && onOpenTransactions && (
            <button type="button" className="link-button" onClick={() => onOpenTransactions({ holiday_id: String(holiday.id) })}>
              {count > 0 ? `View ${count} ${count === 1 ? 'transaction' : 'transactions'} →` : 'View transactions →'}
            </button>
          )}
          {!linked && holiday.start_date && onOpenTransactions && timing !== 'upcoming' && (
            <button
              type="button"
              className="link-button"
              onClick={() => onOpenTransactions({ start_date: holiday.start_date, end_date: holiday.end_date || holiday.start_date })}
            >
              Find transactions from these dates →
            </button>
          )}
        </span>
        <span className="trip-card__actions">
          {linked && (
            <button type="button" className="inlineButton" onClick={() => onExport(holiday)} aria-label={`Export ${holiday.name}`}>Export</button>
          )}
          <button type="button" className="inlineButton" onClick={() => onEdit(holiday)} aria-label={`Edit ${holiday.name}`}>Edit</button>
          <button type="button" className="inlineButton trip-card__delete" onClick={() => onDelete(holiday)} aria-label={`Delete ${holiday.name}`}>Delete</button>
        </span>
      </footer>
    </article>
  );
}
