// "Projections": what your investments and savings could grow to, from today's balances,
// a yearly return, interest on cash and what you put in each month. The monthly amounts
// start at your recent average from transactions; change them to try other plans.
// Return and interest are saved (the return is shared with Purchase check); the rest are what-ifs.
import { useId, useState } from 'react';
import HowItWorks from './HowItWorks';
import { AreaChart, Area, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts';
import NumberSetting from '../../pay/components/NumberSetting';
import SettingField from '../../pay/components/SettingField';
import { formatGBP, formatGBPCompact } from '../../dashboard/utils/dashboard';
import { retirementDate, yearsUntil } from '../../purchase-check/purchaseMath';
import { averagePeriodText, milestoneYears, project, SERIES_COLOURS } from '../investmentMath';

const [INVESTMENTS_COLOUR, SAVINGS_COLOUR] = SERIES_COLOURS;

const PUT_IN = '#4a5568';
const AXIS_TEXT = '#718096';
const GRID = '#edf2f7';
const YEAR_CHOICES = [5, 10, 20, 30];

const round = (v) => Math.round((Number(v) || 0) * 100) / 100;
const yearsText = (n) => `${n} ${n === 1 ? 'year' : 'years'}`;

function ProjectionTooltip({ active, payload }) {
  if (!active || !payload?.length) return null;
  const d = payload[0].payload;
  return (
    <div className="trend-tooltip">
      <div className="trend-tooltip__title">{d.year === 0 ? 'Today' : `In ${yearsText(d.year)}`}</div>
      <div className="trend-tooltip__row"><span>Investments</span><strong>{formatGBP(d.investments)}</strong></div>
      <div className="trend-tooltip__row"><span>Cash savings</span><strong>{formatGBP(d.savings)}</strong></div>
      <div className="trend-tooltip__row"><span>Total</span><strong>{formatGBP(d.total)}</strong></div>
      <div className="trend-tooltip__row"><span>Money put in</span><strong>{formatGBP(d.putIn)}</strong></div>
      <div className="trend-tooltip__row"><span>Growth</span><strong>{formatGBP(d.growth)}</strong></div>
    </div>
  );
}

export default function Projections({ latest, contributions, settings, onSaveSettings }) {
  const averageInvesting = round(contributions.monthly_investing);
  const averageSaving = round(contributions.monthly_saving);
  const [investing, setInvesting] = useState(null); // null = use the average
  const [saving, setSaving] = useState(null);
  const [years, setYears] = useState(10);
  const ids = { ret: useId(), int: useId(), inv: useId(), sav: useId(), yrs: useId() };

  const retireOn = retirementDate(settings.birth_date, settings.retirement_age);
  const yearsToRetire = retireOn ? Math.round(yearsUntil(retireOn)) : null;

  const monthlyInvesting = investing ?? averageInvesting;
  const monthlySaving = saving ?? averageSaving;
  const points = project({
    investments: latest?.investments ?? 0,
    savings: latest?.savings ?? 0,
    monthlyInvesting,
    monthlySaving,
    returnPct: settings.annual_return_pct ?? 7,
    interestPct: settings.savings_interest_pct ?? 0,
    years,
  });
  const end = points[points.length - 1];
  const rows = milestoneYears(years).map(y => points[y]);

  return (
    <section className="dash-card" aria-labelledby="inv-projection-title">
      <header className="dash-card__header">
        <div>
          <h2 id="inv-projection-title" className="dash-card__title">Projections</h2>
          <HowItWorks summary="What your balances could grow to: a guide to compare plans, not a forecast.">
            <p>
              It starts from your latest balances and adds what you put away each month, growing investments at the
              yearly return and cash savings at the interest rate you set. Returns are never guaranteed.
            </p>
          </HowItWorks>
        </div>
      </header>

      <div className="inv-fields">
        <SettingField id={ids.ret} label="Investment return a year" hint="Saved; also used by Purchase check">
          <NumberSetting id={ids.ret} value={settings.annual_return_pct} suffix="%" min={-50} max={50} describedBy={`${ids.ret}-hint`}
            onCommit={v => onSaveSettings({ annual_return_pct: v })} />
        </SettingField>
        <SettingField id={ids.int} label="Interest on savings a year" hint="Saved">
          <NumberSetting id={ids.int} value={settings.savings_interest_pct} suffix="%" min={0} max={25} describedBy={`${ids.int}-hint`}
            onCommit={v => onSaveSettings({ savings_interest_pct: v })} />
        </SettingField>
        <SettingField
          id={ids.inv}
          label="Invest a month"
          hint={investing === null
            ? `Your average ${averagePeriodText(contributions)}`
            : <button type="button" className="link-button" onClick={() => setInvesting(null)}>Use your average ({formatGBP(averageInvesting)})</button>}
        >
          <NumberSetting id={ids.inv} value={monthlyInvesting} prefix="£" min={-1000000} max={1000000} describedBy={`${ids.inv}-hint`}
            onCommit={v => setInvesting(v === averageInvesting ? null : v)} />
        </SettingField>
        <SettingField
          id={ids.sav}
          label="Save a month"
          hint={saving === null
            ? `Your average ${averagePeriodText(contributions)}`
            : <button type="button" className="link-button" onClick={() => setSaving(null)}>Use your average ({formatGBP(averageSaving)})</button>}
        >
          <NumberSetting id={ids.sav} value={monthlySaving} prefix="£" min={-1000000} max={1000000} describedBy={`${ids.sav}-hint`}
            onCommit={v => setSaving(v === averageSaving ? null : v)} />
        </SettingField>
        <SettingField id={ids.yrs} label="Years ahead">
          <NumberSetting id={ids.yrs} value={years} min={1} max={60} integer onCommit={v => setYears(v)} />
        </SettingField>
      </div>
      <div className="inv-years" role="group" aria-label="Quick choice of years ahead">
        {YEAR_CHOICES.map(y => (
          <button key={y} type="button" className={`inv-chip${years === y ? ' inv-chip--on' : ''}`} aria-pressed={years === y} onClick={() => setYears(y)}>
            {yearsText(y)}
          </button>
        ))}
        {yearsToRetire > 0 && yearsToRetire <= 60 && (
          <button type="button" className={`inv-chip${years === yearsToRetire ? ' inv-chip--on' : ''}`} aria-pressed={years === yearsToRetire} onClick={() => setYears(yearsToRetire)}>
            Until you retire ({yearsText(yearsToRetire)})
          </button>
        )}
      </div>

      {!latest && (
        <p className="pay-empty">Starting from £0: add your balances above to project from what you have today.</p>
      )}

      <p className="inv-headline" aria-live="polite">
        In {yearsText(years)} you could have <strong>{formatGBP(end.total)}</strong>:{' '}
        {formatGBP(end.putIn)} put in and <strong className="pay-up">{formatGBP(end.growth)}</strong> growth.
      </p>

      <ul className="pay-legend" aria-label="Chart key">
        <li><span className="pay-legend__swatch pay-legend__swatch--bar" style={{ background: INVESTMENTS_COLOUR }} aria-hidden="true" />Investments</li>
        <li><span className="pay-legend__swatch pay-legend__swatch--bar" style={{ background: SAVINGS_COLOUR }} aria-hidden="true" />Cash savings</li>
        <li><span className="pay-legend__swatch pay-legend__swatch--dashed" style={{ borderColor: PUT_IN }} aria-hidden="true" />Money put in</li>
      </ul>
      <div className="pay-chart">
        <ResponsiveContainer width="100%" height={260}>
          <AreaChart data={points} margin={{ top: 8, right: 24, bottom: 0, left: 0 }}>
            <CartesianGrid vertical={false} stroke={GRID} />
            <XAxis dataKey="year" tickLine={false} axisLine={{ stroke: '#e2e8f0' }} tick={{ fill: AXIS_TEXT, fontSize: 12 }}
              tickFormatter={y => (y === 0 ? 'Now' : `${y}y`)} minTickGap={12} />
            <YAxis tickFormatter={formatGBPCompact} tickLine={false} axisLine={false} tick={{ fill: AXIS_TEXT, fontSize: 12 }} width={52} />
            <Tooltip content={<ProjectionTooltip />} />
            <Area type="monotone" dataKey="investments" stackId="p" stroke={INVESTMENTS_COLOUR} fill={INVESTMENTS_COLOUR} fillOpacity={0.25} strokeWidth={2} isAnimationActive={false} />
            <Area type="monotone" dataKey="savings" stackId="p" stroke={SAVINGS_COLOUR} fill={SAVINGS_COLOUR} fillOpacity={0.25} strokeWidth={2} isAnimationActive={false} />
            <Line type="monotone" dataKey="putIn" stroke={PUT_IN} strokeWidth={2} strokeDasharray="6 4" dot={false} activeDot={false} isAnimationActive={false} />
          </AreaChart>
        </ResponsiveContainer>
      </div>

      <div className="pay-table-wrap">
        <table className="pay-table">
          <caption className="pay-sr-only">Projected balances</caption>
          <thead>
            <tr>
              <th scope="col">After</th>
              <th scope="col" className="num">Investments</th>
              <th scope="col" className="num">Cash savings</th>
              <th scope="col" className="num">Total</th>
              <th scope="col" className="num">Put in</th>
              <th scope="col" className="num">Growth</th>
            </tr>
          </thead>
          <tbody>
            {rows.map(p => (
              <tr key={p.year}>
                <th scope="row">{yearsText(p.year)}</th>
                <td className="num">{formatGBP(p.investments)}</td>
                <td className="num">{formatGBP(p.savings)}</td>
                <td className="num"><strong>{formatGBP(p.total)}</strong></td>
                <td className="num">{formatGBP(p.putIn)}</td>
                <td className="num">{formatGBP(p.growth)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
