// Spending per category for each month of a year or a range of months, grouped by bucket.
import { Fragment, useEffect, useState } from 'react';
import { BUCKETS, UNTAGGED } from '../budgetConstants';
import { budgetLines, lineSpent, monthSlice } from '../budgetMath';
import { formatGBP, monthBounds } from '../../dashboard/utils/dashboard';
import { LineName } from './BudgetTable';

const MONTH_NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const short = (key, withYear) => {
  const [y, m] = key.split('-').map(Number);
  return withYear ? `${MONTH_NAMES[m - 1]} ${String(y).slice(2)}` : MONTH_NAMES[m - 1];
};
const amount = (v) => (v ? formatGBP(v) : '—');

export default function BudgetPeriodTable({ categories, budgets = {}, months, currentKey, fetchRangeActuals, showEmpty, onDrillDown }) {
  const first = months[0];
  const last = months[months.length - 1];
  const [state, setState] = useState({ key: null, data: null, error: null });
  const [collapsed, setCollapsed] = useState({});
  const requestKey = `${first}|${last}`;

  useEffect(() => {
    let live = true;
    fetchRangeActuals(monthBounds(first).start_date, monthBounds(last).end_date)
      .then(data => { if (live) setState({ key: requestKey, data, error: null }); })
      .catch(error => { if (live) setState({ key: requestKey, data: null, error }); });
    return () => { live = false; };
  }, [fetchRangeActuals, first, last, requestKey]);

  if (state.error && state.key === requestKey) {
    return <p className="errorText" role="alert">Couldn’t load spending for these months. Check the backend is running, then try again.</p>;
  }
  if (!state.data || state.key !== requestKey) return <p className="budget-muted budget-loading">Loading spending…</p>;

  const { catMap, subMap } = state.data;
  const slices = months.map(mk => ({ mk, cat: monthSlice(catMap, mk), sub: monthSlice(subMap, mk) }));
  const elapsed = months.filter(mk => mk <= currentKey).length;
  const spansYears = first.slice(0, 4) !== last.slice(0, 4);

  const lines = budgetLines(categories).map(line => {
    const byMonth = slices.map(s => lineSpent(line, s.cat, s.sub));
    return { ...line, byMonth, total: byMonth.reduce((a, b) => a + b, 0) };
  }).filter(l => l.kind !== 'direct' || l.byMonth.some(v => v !== 0));

  const groups = [...BUCKETS, UNTAGGED].map(bucket => {
    const all = lines.filter(l => (bucket.key ? l.bucket === bucket.key : !BUCKETS.some(b => b.key === l.bucket)));
    const shown = (showEmpty ? all : all.filter(l => l.total !== 0 || budgets[l.id]?.amount))
      .slice()
      .sort((a, b) => b.total - a.total || a.name.localeCompare(b.name));
    const byMonth = months.map((_, i) => all.reduce((s, l) => s + l.byMonth[i], 0));
    return { bucket, all, shown, byMonth, total: byMonth.reduce((a, b) => a + b, 0) };
  }).filter(g => g.all.length > 0);

  const grandByMonth = months.map((_, i) => groups.reduce((s, g) => s + g.byMonth[i], 0));
  const grandTotal = grandByMonth.reduce((a, b) => a + b, 0);
  const avg = (total) => (elapsed > 0 ? formatGBP(total / elapsed) : '—');

  const open = (line, filters) => onDrillDown?.({ category: line.categoryFilter, ...filters });
  const cell = (line, value, i) => {
    const mk = months[i];
    const limit = line.kind === 'direct' ? null : budgets[line.id]?.amount;
    const over = limit > 0 && value > limit;
    const future = mk > currentKey;
    const cls = `num${over ? ' is-over' : ''}${future ? ' is-future' : ''}${mk === currentKey ? ' is-current' : ''}`;
    return (
      <td key={mk} className={cls} title={over ? `${formatGBP(value - limit)} over the ${formatGBP(limit)} budget` : undefined}>
        {value !== 0 && onDrillDown ? (
          <button type="button" className="link-button budget-amount" onClick={() => open(line, monthBounds(mk))}>
            {formatGBP(value)}
          </button>
        ) : amount(value)}
      </td>
    );
  };

  return (
    <>
      <p className="budget-period-key">
        Amounts like <span className="budget-period-key__over">£45</span> went over that category’s monthly budget ·
        Average is per month {elapsed < months.length ? `so far (${elapsed} of ${months.length})` : `(${months.length} months)`}
      </p>
      <div className="budget-period-scroll">
        <table className="budgetTable budget-period">
          <thead>
            <tr>
              <th scope="col" className="budget-period__sticky">Category</th>
              <th scope="col" className="num">Budget /mo</th>
              {months.map(mk => (
                <th key={mk} scope="col" className={`num${mk === currentKey ? ' is-current' : ''}`}>
                  {short(mk, spansYears)}
                </th>
              ))}
              <th scope="col" className="num">Total</th>
              <th scope="col" className="num">Average</th>
            </tr>
          </thead>
          <tbody>
            {groups.map(({ bucket, shown, all, byMonth, total }) => {
              const key = bucket.key || 'untagged';
              const isOpen = !collapsed[key];
              const allocated = all.reduce((s, l) => s + (l.kind === 'direct' ? 0 : (budgets[l.id]?.amount || 0)), 0);
              return (
                <Fragment key={key}>
                  <tr className="budget-period__group" style={{ '--bucket-colour': bucket.colour }}>
                    <th scope="rowgroup" className="budget-period__sticky">
                      <button
                        type="button"
                        className="budget-group__toggle"
                        aria-expanded={isOpen}
                        onClick={() => setCollapsed(c => ({ ...c, [key]: isOpen }))}
                      >
                        <span className="budget-group__chevron" aria-hidden="true">{isOpen ? '▾' : '▸'}</span>
                        <span className="budget-group__swatch" aria-hidden="true" />
                        <span className="budget-group__name">{bucket.name}</span>
                      </button>
                    </th>
                    <td className="num">{allocated > 0 ? formatGBP(allocated) : '—'}</td>
                    {byMonth.map((v, i) => (
                      <td key={months[i]} className={`num${months[i] > currentKey ? ' is-future' : ''}${months[i] === currentKey ? ' is-current' : ''}`}>{amount(v)}</td>
                    ))}
                    <td className="num"><strong>{amount(total)}</strong></td>
                    <td className="num">{avg(total)}</td>
                  </tr>
                  {isOpen && shown.map(line => (
                    <tr key={line.key}>
                      <th scope="row" className="budget-period__sticky"><LineName line={line} /></th>
                      <td className="num budget-muted">
                        {line.kind !== 'direct' && budgets[line.id]?.amount ? formatGBP(budgets[line.id].amount) : '—'}
                      </td>
                      {line.byMonth.map((v, i) => cell(line, v, i))}
                      <td className="num">
                        {line.total > 0 && onDrillDown ? (
                          <button
                            type="button"
                            className="link-button budget-amount"
                            onClick={() => open(line, { start_date: monthBounds(first).start_date, end_date: monthBounds(last).end_date })}
                          >
                            <strong>{formatGBP(line.total)}</strong>
                          </button>
                        ) : <strong>{amount(line.total)}</strong>}
                      </td>
                      <td className="num budget-muted">{avg(line.total)}</td>
                    </tr>
                  ))}
                </Fragment>
              );
            })}
          </tbody>
          <tfoot>
            <tr>
              <th scope="row" className="budget-period__sticky">All spending</th>
              <td />
              {grandByMonth.map((v, i) => (
                <td key={months[i]} className={`num${months[i] === currentKey ? ' is-current' : ''}`}>{amount(v)}</td>
              ))}
              <td className="num">{amount(grandTotal)}</td>
              <td className="num">{avg(grandTotal)}</td>
            </tr>
          </tfoot>
        </table>
      </div>
    </>
  );
}
