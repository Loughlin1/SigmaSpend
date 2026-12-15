// Pay actually received each month, as bars stacked by source (each category chosen as
// pay, biggest first at the bottom), with the take-home your pay history expected as a dashed step line to compare.
// Clicking a segment opens that month's transactions for that source; the table view
// underneath has exact figures per source.
import { ComposedChart, Bar, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts';
import { formatGBP, formatGBPCompact, monthBounds, monthLabel } from '../../dashboard/utils/dashboard';

// Fixed order, never cycled (checked for colour-blind separation). Each source's colour
// follows the order it was chosen in, not its size, so reordering never repaints it.
// "Other" is neutral grey.
const SOURCE_COLOURS = ['#2b6cb0', '#dd6b20', '#00a888', '#d28e05', '#6a4ce2', '#e24d8b'];
const OTHER = '#a0aec0';
const EXPECTED = '#4a5568'; // dark grey reference line
const AXIS_TEXT = '#718096';
const GRID = '#edf2f7';

const colourFor = (src, i) => (src.key === 'other' ? OTHER : SOURCE_COLOURS[(src.colour ?? i) % SOURCE_COLOURS.length]);

function ReceivedTooltip({ active, payload, sources, canOpen }) {
  if (!active || !payload?.length) return null;
  const d = payload[0].payload;
  return (
    <div className="trend-tooltip">
      <div className="trend-tooltip__title">{monthLabel(d.key)}</div>
      {sources.length > 1 && sources.map((src, i) => (
        <div key={src.key} className="trend-tooltip__row">
          <span><span className="pay-legend__swatch pay-legend__swatch--bar" style={{ background: colourFor(src, i) }} aria-hidden="true" /> {src.label}</span>
          <strong>{formatGBP(d[src.key])}</strong>
        </div>
      ))}
      <div className="trend-tooltip__row"><span>Received</span><strong>{formatGBP(d.received)}</strong></div>
      {d.expected !== null && (
        <>
          <div className="trend-tooltip__row"><span>Expected take-home</span><strong>{formatGBP(d.expected)}</strong></div>
          <div className="trend-tooltip__row"><span>Difference</span><strong>{formatGBP(d.difference, { signed: true })}</strong></div>
        </>
      )}
      {canOpen && <div className="trend-tooltip__hint">Click a bar to see its transactions</div>}
    </div>
  );
}

export default function PayReceivedChart({ data, sources, onOpenMonth }) {
  const withPay = data.filter(d => d.received > 0);
  const average = withPay.length ? withPay.reduce((s, d) => s + d.received, 0) / withPay.length : 0;
  const total = data.reduce((s, d) => s + d.received, 0);
  const sourceTotal = (key) => data.reduce((s, d) => s + (d[key] ?? 0), 0);
  const hasExpected = data.some(d => d.expected !== null);
  const interval = data.length > 24 ? Math.ceil(data.length / 12) - 1 : data.length > 12 ? 1 : 0;
  const open = (key, src) => {
    if (key && onOpenMonth) onOpenMonth(monthBounds(key), src?.names);
  };

  return (
    <>
      <p className="pay-received__summary">
        <strong>{formatGBP(total)}</strong> received in {data.length} months · average {formatGBP(average)} a month when paid
      </p>
      <ul className="pay-legend" aria-label="Chart key">
        {sources.map((src, i) => (
          <li key={src.key}>
            <span className="pay-legend__swatch pay-legend__swatch--bar" style={{ background: colourFor(src, i) }} aria-hidden="true" />
            {src.label} <strong>{formatGBP(sourceTotal(src.key))}</strong>
          </li>
        ))}
        {hasExpected && (
          <li><span className="pay-legend__swatch pay-legend__swatch--dashed" style={{ borderColor: EXPECTED }} aria-hidden="true" />Expected take-home</li>
        )}
      </ul>
      <div className="pay-chart">
        <ResponsiveContainer width="100%" height={240}>
          <ComposedChart data={data} margin={{ top: 8, right: 24, bottom: 0, left: 0 }} barCategoryGap="22%">
            <CartesianGrid vertical={false} stroke={GRID} />
            <XAxis dataKey="label" tickLine={false} axisLine={{ stroke: '#e2e8f0' }} tick={{ fill: AXIS_TEXT, fontSize: 12 }} interval={interval} />
            <YAxis tickFormatter={formatGBPCompact} tickLine={false} axisLine={false} tick={{ fill: AXIS_TEXT, fontSize: 12 }} width={48} />
            <Tooltip content={<ReceivedTooltip sources={sources} canOpen={Boolean(onOpenMonth)} />} cursor={{ fill: '#f7fafc' }} />
            {sources.map((src, i) => (
              <Bar
                key={src.key}
                dataKey={src.key}
                name={src.label}
                stackId="pay"
                fill={colourFor(src, i)}
                stroke="#fff"
                strokeWidth={sources.length > 1 ? 2 : 0}
                radius={i === sources.length - 1 ? [4, 4, 0, 0] : 0}
                maxBarSize={36}
                cursor={onOpenMonth ? 'pointer' : undefined}
                onClick={(entry) => open(entry?.payload?.key, src)}
                isAnimationActive={false}
              />
            ))}
            {hasExpected && (
              <Line type="stepAfter" dataKey="expected" stroke={EXPECTED} strokeWidth={2} strokeDasharray="6 4" dot={false} activeDot={false} isAnimationActive={false} />
            )}
          </ComposedChart>
        </ResponsiveContainer>
      </div>

      <details className="trend-table">
        <summary>Show as table</summary>
        <table>
          <thead>
            <tr>
              <th scope="col">Month</th>
              {sources.length > 1 && sources.map(src => <th key={src.key} scope="col">{src.label}</th>)}
              <th scope="col">Received</th>
              <th scope="col">Expected</th>
              <th scope="col">Difference</th>
            </tr>
          </thead>
          <tbody>
            {[...data].reverse().map(d => (
              <tr key={d.key}>
                <th scope="row">
                  {onOpenMonth
                    ? <button type="button" className="trend-table__month" onClick={() => open(d.key)}>{monthLabel(d.key, { month: 'short', year: 'numeric' })}</button>
                    : monthLabel(d.key, { month: 'short', year: 'numeric' })}
                </th>
                {sources.length > 1 && sources.map(src => <td key={src.key}>{formatGBP(d[src.key])}</td>)}
                <td>{formatGBP(d.received)}</td>
                <td>{d.expected !== null ? formatGBP(d.expected) : '—'}</td>
                <td>{d.difference !== null ? formatGBP(d.difference, { signed: true }) : '—'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </>
  );
}
