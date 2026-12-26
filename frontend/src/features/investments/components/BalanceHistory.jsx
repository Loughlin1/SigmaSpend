// "Balances over time": your accounts added up on each date you updated any balance (each
// account counted at its latest balance), shown by type, by account or by group, with a
// table of those dates and the change since the one before, split into money put in (from
// your transactions, less money taken out), what accounts you added already held, and growth.
import { useState } from 'react';
import { ComposedChart, Area, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts';
import { formatGBP, formatGBPCompact } from '../../dashboard/utils/dashboard';
import { dayLabel, historyTotals, SPLIT_VIEWS, splitSeries } from '../investmentMath';

const AXIS_TEXT = '#718096';
const GRID = '#edf2f7';

function HistoryTooltip({ active, payload, series }) {
  if (!active || !payload?.length) return null;
  const d = payload[0].payload;
  return (
    <div className="trend-tooltip">
      <div className="trend-tooltip__title">{dayLabel(d.date, { day: 'numeric', month: 'long', year: 'numeric' })}</div>
      {series.map(s => (
        <div key={s.key} className="trend-tooltip__row">
          <span><span className="pay-legend__swatch pay-legend__swatch--bar" style={{ background: s.colour }} aria-hidden="true" /> {s.label}</span>
          <strong>{formatGBP(d[s.key])}</strong>
        </div>
      ))}
      <div className="trend-tooltip__row"><span>Total</span><strong>{formatGBP(d.total)}</strong></div>
      {d.growth !== null && (
        <div className="trend-tooltip__row"><span>Growth since the one before</span><strong>{formatGBP(d.growth, { signed: true })}</strong></div>
      )}
    </div>
  );
}

function Signed({ value }) {
  if (value === null || value === undefined) return <span className="pay-table__muted">—</span>;
  if (value === 0) return formatGBP(0);
  return <span className={value > 0 ? 'pay-up' : 'pay-down'}>{formatGBP(value, { signed: true })}</span>;
}

export default function BalanceHistory({ history, accounts = [], groups = [], onEdit, onRemove }) {
  const [view, setView] = useState('type');
  if (history.length === 0) {
    return (
      <p className="pay-empty">
        No balances saved yet. Add your accounts above, then use <strong>Update balances</strong> to enter what each
        is worth; update them every month or so to see them grow.
      </p>
    );
  }
  const shownView = view === 'group' && groups.length === 0 ? 'type' : view;
  const { series, data, stacked } = splitSeries(shownView, history, accounts, groups);
  const rows = data.map(p => ({ ...p, label: dayLabel(p.date, { month: 'short', year: 'numeric' }) }));
  const names = Object.fromEntries(accounts.map(a => [a.id, a.name]));
  const updatedNames = (p) => Object.keys(p.entered).map(id => names[id] ?? 'Deleted account');
  const totals = historyTotals(history);
  // In the account view, a balance not entered on that date is carried forward: shown grey.
  const carried = (p, s) => shownView === 'account' && p.entered[s.accountIds[0]] === undefined;

  return (
    <>
      {totals && (
        <p className="pay-received__summary">
          Since {dayLabel(totals.from)}: <strong>{formatGBP(totals.change, { signed: true })}</strong> in total,
          of which <strong>{formatGBP(Math.abs(totals.contributed))}</strong> was money you{' '}
          {totals.contributed < 0 ? 'took out' : 'put in'}
          {totals.added > 0 && <>, <strong>{formatGBP(totals.added)}</strong> was already in accounts you added</>} and{' '}
          <strong>{formatGBP(totals.growth, { signed: true })}</strong> was growth.
        </p>
      )}

      <div className="inv-split">
        <div className="inv-split__control" role="group" aria-label="Show by">
          <span className="inv-split__label" aria-hidden="true">Show by</span>
          {SPLIT_VIEWS.map(v => (
            <button
              key={v.key}
              type="button"
              className={`inv-chip${shownView === v.key ? ' inv-chip--on' : ''}`}
              aria-pressed={shownView === v.key}
              disabled={v.key === 'group' && groups.length === 0}
              title={v.key === 'group' && groups.length === 0 ? 'Make a group first' : undefined}
              onClick={() => setView(v.key)}
            >
              {v.label}
            </button>
          ))}
        </div>
        <ul className="pay-legend inv-split__legend" aria-label="Chart key">
          {series.map(s => (
            <li key={s.key}>
              <span className={`pay-legend__swatch ${stacked ? 'pay-legend__swatch--bar' : ''}`} style={{ background: s.colour }} aria-hidden="true" />
              {s.label}
            </li>
          ))}
        </ul>
      </div>
      {!stacked && (
        <p className="pc-field__hint inv-split__note">Groups can share accounts, so their lines needn’t add up to your total.</p>
      )}
      {shownView !== 'type' && (
        <p className="pc-field__hint inv-split__note">
          Under each balance: money put in from its linked transactions, and growth.
        </p>
      )}

      <div className="pay-chart">
        <ResponsiveContainer width="100%" height={260}>
          <ComposedChart data={rows} margin={{ top: 8, right: 24, bottom: 0, left: 0 }}>
            <CartesianGrid vertical={false} stroke={GRID} />
            <XAxis dataKey="label" tickLine={false} axisLine={{ stroke: '#e2e8f0' }} tick={{ fill: AXIS_TEXT, fontSize: 12 }} minTickGap={16} />
            <YAxis tickFormatter={formatGBPCompact} tickLine={false} axisLine={false} tick={{ fill: AXIS_TEXT, fontSize: 12 }} width={52} />
            <Tooltip content={<HistoryTooltip series={series} />} />
            {series.map(s => (stacked
              ? <Area key={s.key} type="monotone" dataKey={s.key} name={s.label} stackId="bal" stroke={s.colour} fill={s.colour} fillOpacity={0.25} strokeWidth={2} isAnimationActive={false} />
              : <Line key={s.key} type="monotone" dataKey={s.key} name={s.label} stroke={s.colour} strokeWidth={2} dot={{ r: 3 }} isAnimationActive={false} />
            ))}
          </ComposedChart>
        </ResponsiveContainer>
      </div>

      <div className="pay-table-wrap">
        <table className="pay-table inv-history-table">
          <thead>
            <tr>
              <th scope="col">Date</th>
              {series.map(s => <th key={s.key} scope="col" className="num">{s.label}</th>)}
              <th scope="col" className="num">Total</th>
              <th scope="col" className="num">Change</th>
              <th scope="col" className="num">Put in</th>
              <th scope="col" className="num">Growth</th>
              {shownView !== 'account' && <th scope="col">Updated</th>}
              <th scope="col"><span className="pay-sr-only">Actions</span></th>
            </tr>
          </thead>
          <tbody>
            {[...rows].reverse().map(p => {
              const label = dayLabel(p.date);
              return (
                <tr key={p.date}>
                  <th scope="row">{label}</th>
                  {series.map(s => (
                    <td
                      key={s.key}
                      className={`num${carried(p, s) ? ' inv-carried' : ''}`}
                      title={carried(p, s) ? 'Not updated on this date: its balance from before' : undefined}
                    >
                      {formatGBP(p[s.key])}
                      {p[`${s.key}__added`] > 0 && (
                        <span className="inv-cell-split">{formatGBP(p[`${s.key}__added`], { signed: true })} added</span>
                      )}
                      {p[`${s.key}__in`] !== undefined && (p[`${s.key}__in`] !== 0 || p[`${s.key}__growth`] !== 0) && (
                        <span className="inv-cell-split">
                          {p[`${s.key}__in`] !== 0 && <>{formatGBP(p[`${s.key}__in`], { signed: true })} in</>}
                          {p[`${s.key}__in`] !== 0 && p[`${s.key}__growth`] !== 0 && ' · '}
                          {p[`${s.key}__growth`] !== 0 && (
                            <span className={p[`${s.key}__growth`] > 0 ? 'pay-up' : 'pay-down'}>
                              {formatGBP(p[`${s.key}__growth`], { signed: true })} growth
                            </span>
                          )}
                        </span>
                      )}
                    </td>
                  ))}
                  <td className="num">{formatGBP(p.total)}</td>
                  <td className="num"><Signed value={p.change} /></td>
                  <td className="num">{p.contributed === null ? <span className="pay-table__muted">—</span> : formatGBP(p.contributed)}
                    {p.added > 0 && (
                      <span className="inv-cell-split" title="Already in accounts you added on this date">
                        {formatGBP(p.added, { signed: true })} added
                      </span>
                    )}
                  </td>
                  <td className="num"><Signed value={p.growth} /></td>
                  {shownView !== 'account' && (
                    <td className="inv-updated" title={updatedNames(p).join(', ')}>
                      {Object.keys(p.entered).length} of {accounts.length || Object.keys(p.entered).length}
                    </td>
                  )}
                  <td className="pay-table__actions">
                    <button type="button" className="inlineButton" onClick={() => onEdit(p)} aria-label={`Edit balances on ${label}`}>Edit</button>
                    <button type="button" className="inlineButton pay-table__remove" onClick={() => onRemove(p)} aria-label={`Remove balances on ${label}`}>Remove</button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </>
  );
}
