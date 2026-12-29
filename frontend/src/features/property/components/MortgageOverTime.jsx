// The mortgage: rate, length and overpayments; payments if rates change; and what's owed
// against what the home is worth, year by year.
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import PlanField from './PlanField';
import { formatGBP, formatGBPCompact } from '../../dashboard/utils/dashboard';
import { SERIES_COLOURS } from '../../investments/investmentMath';
import { durationText, mortgageSchedule, ownershipOverTime, paymentsAtRates } from '../propertyMath';

const [OWED, YOURS] = SERIES_COLOURS;
const AXIS_TEXT = '#718096';
// Every 5 years, or every year on a short mortgage.
const yearTicks = (last) => {
  const step = last <= 8 ? 1 : 5;
  return Array.from({ length: Math.floor(last / step) + 1 }, (_, i) => i * step);
};
const yearsText = (n) => `${n} ${n === 1 ? 'year' : 'years'}`;

function ChartTooltip({ active, payload }) {
  if (!active || !payload?.length) return null;
  const d = payload[0].payload;
  return (
    <div className="trend-tooltip">
      <div className="trend-tooltip__title">{d.year === 0 ? 'When you buy' : `After ${yearsText(d.year)}`}</div>
      <div className="trend-tooltip__row"><span>Home worth</span><strong>{formatGBP(d.worth)}</strong></div>
      <div className="trend-tooltip__row"><span>Still owed</span><strong>{formatGBP(d.owed)}</strong></div>
      <div className="trend-tooltip__row"><span>Your share</span><strong>{formatGBP(d.yours)}</strong></div>
    </div>
  );
}

function ageAtEnd(birthDate, years, today = new Date()) {
  if (!birthDate) return null;
  const [y, m, d] = birthDate.split('-').map(Number);
  const hadBirthday = today.getMonth() + 1 > m || (today.getMonth() + 1 === m && today.getDate() >= d);
  return today.getFullYear() - y - (hadBirthday ? 0 : 1) + years;
}

export default function MortgageOverTime({ plan, p, home, settings, onSave }) {
  const field = { plan, onSave, money: false };
  const options = { loan: home.loan, ratePct: p.rate_pct, years: p.term_years };
  const plain = mortgageSchedule(options);
  const actual = mortgageSchedule({ ...options, overpayment: p.overpayment_monthly });
  const early = plain.months - actual.months;
  const points = ownershipOverTime(home, p);
  const rows = [...new Set([1, 2, 5, 10, 15, 20, 25, 30, 40, p.term_years])]
    .filter(y => y <= p.term_years).sort((a, b) => a - b).map(y => points[y]);
  const age = ageAtEnd(settings.birth_date, p.term_years);
  const late = age !== null && settings.retirement_age && age > settings.retirement_age;

  return (
    <section className="dash-card" aria-labelledby="prop-mortgage-title">
      <h2 id="prop-mortgage-title" className="dash-card__title">The mortgage over time</h2>
      <div className="prop-fields prop-fields--row">
        <PlanField {...field} name="rate_pct" label="Interest rate" suffix="%" min={0} max={25}
          hint={plan.rate_pct == null ? 'About average in December 2026: use a rate you’re offered' : null} />
        <PlanField {...field} name="term_years" label="Length" suffix="years" min={1} max={50} integer
          hint={age === null ? null : `You’d be ${age} at the end${late ? ', past your retirement age: some lenders won’t' : ''}`} />
        <PlanField {...field} money name="overpayment_monthly" label="Overpay a month" hint="Fixed deals often limit this to 10% of the loan a year" />
        <PlanField {...field} name="growth_pct" label="Home value growth a year" suffix="%" min={-20} max={20} hint="A guess: prices can fall too" />
      </div>

      {home.loan > 0 ? (
        <>
          <p className="inv-headline" aria-live="polite">
            You’d pay <strong>{formatGBP(actual.paid)}</strong> back on a {formatGBP(home.loan)} mortgage:{' '}
            <strong>{formatGBP(actual.interest)}</strong> of it is interest.
            {p.overpayment_monthly > 0 && (
              <> Overpaying saves {formatGBP(plain.interest - actual.interest)} of interest{early > 0 && ` and finishes ${durationText(early)} early`}.</>
            )}
          </p>
          <h3 className="prop-subtitle">If the rate changes</h3>
          <div className="pay-table-wrap">
            <table className="pay-table prop-rates">
              <caption className="pay-sr-only">Monthly mortgage payment at different rates</caption>
              <thead><tr><th scope="col">Rate</th><th scope="col" className="num">Mortgage a month</th><th scope="col" className="num">Change</th></tr></thead>
              <tbody>
                {paymentsAtRates(home.loan, p).map(r => (
                  <tr key={r.step}>
                    <th scope="row">{r.rate}%{r.step === 0 && <span className="pay-table__tag">Yours</span>}</th>
                    <td className="num">{formatGBP(r.payment)}</td>
                    <td className="num">{r.step === 0 ? '—' : formatGBP(r.change, { signed: true })}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      ) : <p className="inv-headline">No mortgage needed at this price.</p>}

      <h3 className="prop-subtitle">What you’d own</h3>
      <ul className="pay-legend" aria-label="Chart key">
        <li><span className="pay-legend__swatch pay-legend__swatch--bar" style={{ background: OWED }} aria-hidden="true" />Still owed</li>
        <li><span className="pay-legend__swatch pay-legend__swatch--bar" style={{ background: YOURS }} aria-hidden="true" />Your share</li>
      </ul>
      <div className="pay-chart">
        <ResponsiveContainer width="100%" height={260}>
          {/* A share below zero (worth less than is owed) can't be stacked, so it draws as none. */}
          <AreaChart data={points.map(d => ({ ...d, share: Math.max(0, d.yours) }))} margin={{ top: 8, right: 24, bottom: 0, left: 0 }}>
            <CartesianGrid vertical={false} stroke="#edf2f7" />
            <XAxis dataKey="year" tickLine={false} axisLine={{ stroke: '#e2e8f0' }} tick={{ fill: AXIS_TEXT, fontSize: 12 }}
              tickFormatter={y => (y === 0 ? 'Now' : `${y}y`)} ticks={yearTicks(points.at(-1)?.year ?? 0)} interval={0} />
            <YAxis tickFormatter={formatGBPCompact} tickLine={false} axisLine={false} tick={{ fill: AXIS_TEXT, fontSize: 12 }} width={56} />
            <Tooltip content={<ChartTooltip />} />
            <Area type="monotone" dataKey="owed" stackId="h" stroke={OWED} fill={OWED} fillOpacity={0.25} strokeWidth={2} isAnimationActive={false} />
            <Area type="monotone" dataKey="share" stackId="h" stroke={YOURS} fill={YOURS} fillOpacity={0.25} strokeWidth={2} isAnimationActive={false} />
          </AreaChart>
        </ResponsiveContainer>
      </div>
      <div className="pay-table-wrap">
        <table className="pay-table">
          <caption className="pay-sr-only">Owning the home over time</caption>
          <thead>
            <tr>
              <th scope="col">After</th><th scope="col" className="num">Home worth</th><th scope="col" className="num">Still owed</th>
              <th scope="col" className="num">Your share</th><th scope="col" className="num">Interest so far</th><th scope="col" className="num">All costs so far</th>
            </tr>
          </thead>
          <tbody>
            {rows.map(d => (
              <tr key={d.year}>
                <th scope="row">{yearsText(d.year)}</th>
                <td className="num">{formatGBP(d.worth)}</td><td className="num">{formatGBP(d.owed)}</td>
                <td className="num"><strong>{formatGBP(d.yours)}</strong></td>
                <td className="num">{formatGBP(d.interest)}</td><td className="num">{formatGBP(d.costs)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="pc-field__hint">
        All costs is the money you don’t get back: buying costs, interest, bills and upkeep, at today’s prices. The rate is
        kept the same throughout; in practice it changes each time a deal ends.
      </p>
    </section>
  );
}
