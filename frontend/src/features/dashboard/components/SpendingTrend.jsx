// src/features/dashboard/components/SpendingTrend.jsx
// Twelve months of spending as one series of bars. The selected month is the darker bar;
// clicking a bar selects that month. A table view sits underneath for exact figures.
import { BarChart, Bar, Cell, XAxis, YAxis, CartesianGrid, Tooltip, ReferenceLine, ResponsiveContainer } from 'recharts';
import { formatGBP, formatGBPCompact, monthLabel } from '../utils/dashboard';

const BAR = '#90cdf4';          // blue, lighter step
const BAR_SELECTED = '#2b6cb0'; // same hue, darker step
const AXIS_TEXT = '#718096';
const GRID = '#edf2f7';

function TrendTooltip({ active, payload }) {
  if (!active || !payload?.length) return null;
  const d = payload[0].payload;
  return (
    <div className="trend-tooltip">
      <div className="trend-tooltip__title">{monthLabel(d.key)}</div>
      <div className="trend-tooltip__row"><span>Spent</span><strong>{formatGBP(d.expenses)}</strong></div>
      <div className="trend-tooltip__row"><span>Income</span><strong>{formatGBP(d.income)}</strong></div>
      <div className="trend-tooltip__row"><span>Saved</span><strong>{formatGBP(d.saved)}</strong></div>
      <div className="trend-tooltip__hint">Click to view this month</div>
    </div>
  );
}

export default function SpendingTrend({ months, totals, selected, onSelect }) {
  const data = months.map(key => ({
    key,
    label: monthLabel(key, { month: 'short' }),
    expenses: totals[key]?.expenses ?? 0,
    income: totals[key]?.income ?? 0,
    saved: totals[key]?.saved ?? 0,
  }));
  const active = data.filter(d => d.expenses > 0);
  const average = active.length ? active.reduce((s, d) => s + d.expenses, 0) / active.length : 0;

  return (
    <>
      {average > 0 && (
        <p className="trend-key">
          <span className="trend-key__swatch" aria-hidden="true" />
          Average {formatGBP(average)} a month
        </p>
      )}
      <div className="trend-chart">
        <ResponsiveContainer width="100%" height={220}>
          <BarChart data={data} margin={{ top: 8, right: 4, bottom: 0, left: 0 }} barCategoryGap="22%">
            <CartesianGrid vertical={false} stroke={GRID} />
            <XAxis dataKey="label" tickLine={false} axisLine={{ stroke: '#e2e8f0' }} tick={{ fill: AXIS_TEXT, fontSize: 12 }} interval={0} />
            <YAxis tickFormatter={formatGBPCompact} tickLine={false} axisLine={false} tick={{ fill: AXIS_TEXT, fontSize: 12 }} width={48} />
            <Tooltip content={<TrendTooltip />} cursor={{ fill: '#f7fafc' }} />
            {average > 0 && <ReferenceLine y={average} stroke="#a0aec0" strokeDasharray="4 4" ifOverflow="extendDomain" />}
            <Bar
              dataKey="expenses"
              radius={[4, 4, 0, 0]}
              maxBarSize={36}
              cursor="pointer"
              onClick={(entry) => onSelect(entry?.payload?.key ?? entry?.key)}
              isAnimationActive={false}
            >
              {data.map(d => <Cell key={d.key} fill={d.key === selected ? BAR_SELECTED : BAR} />)}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>

      <details className="trend-table">
        <summary>Show as table</summary>
        <table>
          <thead>
            <tr><th scope="col">Month</th><th scope="col">Spent</th><th scope="col">Income</th><th scope="col">Saved</th><th scope="col">Net</th></tr>
          </thead>
          <tbody>
            {[...data].reverse().map(d => (
              <tr key={d.key} aria-current={d.key === selected ? 'true' : undefined}>
                <th scope="row">
                  <button type="button" className="trend-table__month" onClick={() => onSelect(d.key)}>
                    {monthLabel(d.key, { month: 'short', year: 'numeric' })}
                  </button>
                </th>
                <td>{formatGBP(d.expenses)}</td>
                <td>{formatGBP(d.income)}</td>
                <td>{formatGBP(d.saved)}</td>
                <td>{formatGBP(d.income - d.expenses, { signed: true })}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </>
  );
}
