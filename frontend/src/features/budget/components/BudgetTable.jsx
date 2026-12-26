// The month's spending per category, grouped by bucket, where you set each category's
// bucket and monthly budget.
import { useState } from 'react';
import { BUCKETS, BUCKET_OPTIONS, UNTAGGED } from '../budgetConstants';
import { bucketTarget, budgetStatus } from '../budgetMath';
import { formatGBP } from '../../dashboard/utils/dashboard';
import MoneyInput from './MoneyInput';

const money = (v) => formatGBP(v, { decimals: 2 });

export function LineName({ line }) {
  return (
    <span className="budget-line">
      <span className="budget-line__icon" aria-hidden="true">{line.icon}</span>
      <span>
        {line.parentName && <span className="budget-line__parent">{line.parentName} › </span>}
        {line.name}
      </span>
    </span>
  );
}

function BudgetUsed({ spent, limit }) {
  const status = budgetStatus(spent, limit);
  if (status === 'none') return <span className="budget-muted">No budget</span>;
  return (
    <span className={`budget-used budget-used--${status}`}>
      <span
        className="budget-used__track"
        role="progressbar"
        aria-label="Budget used"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.max(0, Math.min(100, Math.round((spent / limit) * 100)))}
      >
        <span className="budget-used__fill" style={{ width: `${Math.max(0, Math.min(100, (spent / limit) * 100))}%` }} />
      </span>
      <span className={`budget-status budget-status--${status}`}>
        {status === 'over'
          ? <><span aria-hidden="true">⚠ </span>{formatGBP(spent - limit)} over</>
          : <>{formatGBP(limit - spent)} left</>}
      </span>
    </span>
  );
}

function BucketSection({ bucket, lines, allCount, budgets, target, onBudgetChange, onBucketChange, onOpen }) {
  const [open, setOpen] = useState(true);
  const sectionId = `budget-bucket-${bucket.key || 'untagged'}`;
  const spent = lines.reduce((s, l) => s + l.spent, 0);
  // A "No subcategory" line shares its parent's id, but a parent's budget covers the whole
  // category (see WholeCategoryBudgets), so it isn't counted here.
  const allocated = lines.reduce((s, l) => s + (l.kind === 'direct' ? 0 : (budgets[l.id]?.amount || 0)), 0);
  const overAllocated = target && target.amount > 0 && allocated > target.amount;
  const hidden = allCount - lines.length;

  return (
    <section id={sectionId} className="budget-group" style={{ '--bucket-colour': bucket.colour }}>
      <header className="budget-group__header">
        <button
          type="button"
          className="budget-group__toggle"
          aria-expanded={open}
          aria-controls={`${sectionId}-rows`}
          onClick={() => setOpen(o => !o)}
        >
          <span className="budget-group__chevron" aria-hidden="true">{open ? '▾' : '▸'}</span>
          <span className="budget-group__swatch" aria-hidden="true" />
          <span className="budget-group__name">{bucket.name}</span>
          <span className="budget-group__count">{allCount} {allCount === 1 ? 'category' : 'categories'}</span>
        </button>
        <span className="budget-group__figures">
          <span><strong>{money(spent)}</strong> spent</span>
          {allocated > 0 && <span>{money(allocated)} in category budgets</span>}
        </span>
      </header>

      {overAllocated && (
        <p className="budget-group__warning">
          <span aria-hidden="true">⚠ </span>
          Category budgets add up to {formatGBP(allocated - target.amount)} more than the {bucket.name} target of {formatGBP(target.amount)}.
        </p>
      )}
      {!bucket.key && open && (
        <p className="budget-group__hint">Spending here isn’t counted in Needs, Wants or Savings. Pick a bucket to include it.</p>
      )}

      {open && (
        <div id={`${sectionId}-rows`} className="budget-group__body">
          {lines.length === 0 ? (
            <p className="budget-muted budget-group__empty">
              Nothing spent here this month.{hidden > 0 ? ' Tick “Show categories with nothing spent” to see them.' : ''}
            </p>
          ) : (
            <table className="budgetTable">
              <thead>
                <tr>
                  <th scope="col">Category</th>
                  <th scope="col">Bucket</th>
                  <th scope="col">Monthly budget</th>
                  <th scope="col" className="num">Spent</th>
                  <th scope="col">Budget used</th>
                </tr>
              </thead>
              <tbody>
                {lines.map(line => {
                  const budget = budgets[line.id]?.amount;
                  const label = line.parentName ? `${line.parentName} › ${line.name}` : line.name;
                  return (
                    <tr key={line.key}>
                      <th scope="row"><LineName line={line} /></th>
                      <td>
                        <select
                          value={line.bucket}
                          onChange={e => onBucketChange(line.id, e.target.value)}
                          className="budget-select"
                          aria-label={`Bucket for ${label}`}
                        >
                          {BUCKET_OPTIONS.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
                        </select>
                      </td>
                      <td>
                        {line.kind === 'direct' ? (
                          <span className="budget-muted" title={`A budget for all of ${line.parentName} goes under Whole-category budgets`}>—</span>
                        ) : (
                          <MoneyInput
                            value={budget}
                            onCommit={v => onBudgetChange(line.id, v)}
                            label={`Monthly budget for ${label}`}
                          />
                        )}
                      </td>
                      <td className="num">
                        {line.spent !== 0 && onOpen ? (
                          <button
                            type="button"
                            className="link-button budget-amount"
                            onClick={() => onOpen(line)}
                            title={`See ${label} transactions`}
                          >
                            {money(line.spent)}
                          </button>
                        ) : (
                          <span className="budget-amount">{money(line.spent)}</span>
                        )}
                      </td>
                      <td>
                        {line.kind === 'direct' ? <span className="budget-muted">—</span> : <BudgetUsed spent={line.spent} limit={budget} />}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      )}
    </section>
  );
}

/**
 * Budgets for a whole category with subcategories: everything filed under it, its
 * subcategories included. They show on the Overview like any other budget. Their spending is
 * already in the bucket sections above, so it isn't added to any total here.
 */
export function WholeCategoryBudgets({ items, budgets = {}, onBudgetChange, onOpen }) {
  const [open, setOpen] = useState(true);
  if (!items.length) return null;
  const sectionId = 'budget-whole-categories';
  const withBudget = items.filter(i => budgets[i.id]?.amount).length;

  return (
    <section id={sectionId} className="budget-group budget-group--whole" style={{ '--bucket-colour': '#718096' }}>
      <header className="budget-group__header">
        <button
          type="button"
          className="budget-group__toggle"
          aria-expanded={open}
          aria-controls={`${sectionId}-rows`}
          onClick={() => setOpen(o => !o)}
        >
          <span className="budget-group__chevron" aria-hidden="true">{open ? '▾' : '▸'}</span>
          <span className="budget-group__swatch" aria-hidden="true" />
          <span className="budget-group__name">Whole-category budgets</span>
          <span className="budget-group__count">{withBudget} of {items.length} set</span>
        </button>
      </header>

      {open && (
        <div id={`${sectionId}-rows`} className="budget-group__body">
          <p className="budget-group__hint">
            One budget for everything in a category, subcategories included. Its spending is already counted in the buckets above.
          </p>
          <table className="budgetTable">
            <thead>
              <tr>
                <th scope="col">Category</th>
                <th scope="col">Monthly budget</th>
                <th scope="col" className="num">Spent</th>
                <th scope="col">Budget used</th>
              </tr>
            </thead>
            <tbody>
              {items.map(item => {
                const budget = budgets[item.id]?.amount;
                const label = `All of ${item.name}`;
                return (
                  <tr key={item.key}>
                    <th scope="row">
                      <LineName line={{ icon: item.icon, name: label }} />
                      <span className="budget-muted"> · {item.subCount} {item.subCount === 1 ? 'subcategory' : 'subcategories'}</span>
                    </th>
                    <td>
                      <MoneyInput
                        value={budget}
                        onCommit={v => onBudgetChange(item.id, v)}
                        label={`Monthly budget for ${label}`}
                      />
                    </td>
                    <td className="num">
                      {item.spent !== 0 && onOpen ? (
                        <button
                          type="button"
                          className="link-button budget-amount"
                          onClick={() => onOpen(item)}
                          title={`See ${item.name} transactions`}
                        >
                          {money(item.spent)}
                        </button>
                      ) : (
                        <span className="budget-amount">{money(item.spent)}</span>
                      )}
                    </td>
                    <td><BudgetUsed spent={item.spent} limit={budget} /></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

export default function BudgetTable({ lines, budgets = {}, bucketBudgets = {}, income, showEmpty, onBudgetChange, onBucketChange, onOpen }) {
  const groups = [...BUCKETS, UNTAGGED].map(bucket => {
    const all = lines.filter(l => (bucket.key ? l.bucket === bucket.key : !BUCKETS.some(b => b.key === l.bucket)));
    const shown = (showEmpty ? all : all.filter(l => l.spent !== 0 || budgets[l.id]?.amount))
      .slice()
      .sort((a, b) => b.spent - a.spent || a.name.localeCompare(b.name));
    return { bucket, all, shown };
  });

  return (
    <div className="budget-groups">
      {groups.filter(g => g.all.length > 0).map(({ bucket, all, shown }) => (
        <BucketSection
          key={bucket.key || 'untagged'}
          bucket={bucket}
          lines={shown}
          allCount={all.length}
          budgets={budgets}
          target={bucket.key ? bucketTarget(bucket, bucketBudgets, income) : null}
          onBudgetChange={onBudgetChange}
          onBucketChange={onBucketChange}
          onOpen={onOpen}
        />
      ))}
    </div>
  );
}
