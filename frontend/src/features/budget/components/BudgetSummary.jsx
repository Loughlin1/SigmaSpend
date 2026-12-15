// The month against the 60/30/10 plan: how take-home pay was split, and each bucket's target.
import { useState } from 'react';
import { BUCKETS } from '../budgetConstants';
import { bucketTarget, bucketTotals, budgetStatus } from '../budgetMath';
import { formatGBP, monthLabel } from '../../dashboard/utils/dashboard';
import { Link } from 'react-router';
import MoneyInput from './MoneyInput';

const pct = (part, whole) => (whole > 0 ? Math.round((part / whole) * 100) : 0);

function StatusText({ status, spent, limit }) {
  if (status === 'none') return <span className="budget-status">No target yet</span>;
  if (status === 'over') {
    return <span className="budget-status budget-status--over"><span aria-hidden="true">⚠ </span>{formatGBP(spent - limit)} over</span>;
  }
  return (
    <span className={`budget-status budget-status--${status}`}>
      <span aria-hidden="true">{status === 'near' ? '● ' : '✓ '}</span>{formatGBP(limit - spent)} left
    </span>
  );
}

/** One bar showing how take-home pay was split between the buckets, and what's left. */
function SplitBar({ totals, income }) {
  const spent = BUCKETS.reduce((s, b) => s + totals[b.key], 0);
  const scale = Math.max(income, spent);
  if (!(scale > 0)) return null;
  const left = Math.max(0, income - spent);
  const segments = [
    ...BUCKETS.map(b => ({ key: b.key, name: b.name, value: totals[b.key], colour: b.colour })),
    { key: 'left', name: 'Not spent', value: left, colour: '#e2e8f0' },
  ].filter(s => s.value > 0);

  return (
    <figure className="split-bar">
      <div className="split-bar__track" aria-hidden="true">
        {segments.map(s => (
          <span
            key={s.key}
            className="split-bar__segment"
            style={{ width: `${(s.value / scale) * 100}%`, background: s.colour }}
            title={`${s.name}: ${formatGBP(s.value)}`}
          />
        ))}
      </div>
      <figcaption>
        <ul className="split-bar__legend">
          {segments.map(s => (
            <li key={s.key}>
              <span className="split-bar__swatch" style={{ background: s.colour }} aria-hidden="true" />
              {s.name} <strong>{formatGBP(s.value)}</strong>
              {income > 0 && <span className="split-bar__share"> · {pct(s.value, income)}% of take-home</span>}
            </li>
          ))}
        </ul>
      </figcaption>
    </figure>
  );
}

function BucketCard({ bucket, spent, target, onTargetChange }) {
  const [editing, setEditing] = useState(false);
  const status = budgetStatus(spent, target.amount);
  const share = `${Math.round(bucket.share * 100)}%`;
  const inputId = `bucket-target-${bucket.key}`;

  return (
    <li className={`bucket-card bucket-card--${status}`} style={{ '--bucket-colour': bucket.colour }}>
      <div className="bucket-card__head">
        <h3 className="bucket-card__name">
          <span className="bucket-card__swatch" aria-hidden="true" />{bucket.name}
        </h3>
        <span className="bucket-card__share">{target.custom ? 'Your own target' : `${share} of take-home`}</span>
      </div>

      <p className="bucket-card__figures">
        <span className="bucket-card__spent">{formatGBP(spent)}</span>
        {target.amount > 0 && <span className="bucket-card__of"> of {formatGBP(target.amount)}</span>}
      </p>

      <div
        className="bucket-card__track"
        role="progressbar"
        aria-label={`${bucket.name} target used`}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={target.amount > 0 ? Math.min(100, pct(spent, target.amount)) : 0}
      >
        <span className="bucket-card__fill" style={{ width: `${target.amount > 0 ? Math.min(100, (spent / target.amount) * 100) : 0}%` }} />
      </div>

      <div className="bucket-card__foot">
        <StatusText status={status} spent={spent} limit={target.amount} />
        {editing ? (
          <span className="bucket-card__edit">
            <label htmlFor={inputId} className="visually-hidden">{bucket.name} monthly target</label>
            <MoneyInput
              id={inputId}
              value={target.custom ? target.amount : ''}
              placeholder={target.custom ? '' : String(target.amount || '')}
              onCommit={(v) => onTargetChange(bucket.key, v)}
              onDone={() => setEditing(false)}
              autoFocus
            />
          </span>
        ) : (
          <span className="bucket-card__actions">
            <button type="button" className="link-button" onClick={() => setEditing(true)}>
              Change target
            </button>
            {target.custom && (
              <button type="button" className="link-button" onClick={() => onTargetChange(bucket.key, '')}>
                Use {share}
              </button>
            )}
          </span>
        )}
      </div>
    </li>
  );
}

export default function BudgetSummary({ lines, income, bucketBudgets, onBucketBudgetChange, monthName, incomeFrom }) {
  const takeHome = Number(income) || 0;
  const totals = bucketTotals(lines);
  const spent = BUCKETS.reduce((s, b) => s + totals[b.key], 0);
  const untagged = totals[''];
  const overall = budgetStatus(spent, takeHome);

  return (
    <section className="budget-summary" aria-labelledby="budget-summary-title">
      <div className="budget-summary__top">
        <div>
          <h2 id="budget-summary-title" className="budget-summary__title">Your 60/30/10 plan</h2>
          <p className="budget-summary__headline">
            <strong>{formatGBP(spent)}</strong> spent in {monthName}
            {takeHome > 0 && <> of {formatGBP(takeHome)} take-home</>}
          </p>
          {takeHome > 0 && (
            <p className={`budget-summary__status budget-status--${overall}`}>
              {overall === 'over'
                ? <><span aria-hidden="true">⚠ </span>{formatGBP(spent - takeHome)} more than you took home</>
                : <><span aria-hidden="true">✓ </span>{formatGBP(takeHome - spent)} not spent</>}
            </p>
          )}
        </div>
        <div className="budget-summary__income">
          <span>Monthly take-home pay</span>
          <span className="budget-summary__income-value">
            {takeHome > 0 ? formatGBP(takeHome) : 'Not set'}
          </span>
          <p className="budget-summary__income-from">
            {incomeFrom ? `Your pay since ${monthLabel(incomeFrom)}. ` : ''}
            <Link to="/pay">{takeHome > 0 ? 'Change it on the Pay page' : 'Add it on the Pay page'}</Link>
          </p>
        </div>
      </div>

      {takeHome > 0 ? (
        <SplitBar totals={totals} income={takeHome} />
      ) : (
        <p className="budget-summary__setup">
          Add your monthly take-home pay on the Pay page to split it 60/30/10 into Needs, Wants and Savings targets.
        </p>
      )}

      <ul className="bucket-cards">
        {BUCKETS.map(b => (
          <BucketCard
            key={b.key}
            bucket={b}
            spent={totals[b.key]}
            target={bucketTarget(b, bucketBudgets, takeHome)}
            onTargetChange={onBucketBudgetChange}
          />
        ))}
      </ul>

      {untagged > 0 && (
        <p className="budget-summary__note">
          {formatGBP(untagged)} went to categories that aren’t in a bucket, so it isn’t counted above.{' '}
          <a href="#budget-bucket-untagged">Choose buckets for them</a>.
        </p>
      )}
    </section>
  );
}
