// A home you already own: your mortgage, what happens when the deal ends, what the home costs
// a month, and big jobs to save for.
import { useId, useState } from 'react';
import PlanField, { PlanNumber } from './PlanField';
import SettingField from '../../pay/components/SettingField';
import BigJobs from './BigJobs';
import { Row } from './HomeCosts';
import { formatGBP, isMonthKey, monthLabel, shiftMonth, toMonthKey } from '../../dashboard/utils/dashboard';
import { durationText, withDefaults } from '../propertyMath';
import { currentMortgage, jobsPlan, nextDeal, ownCosts } from '../ownMath';

const pct = (v) => `${v.toFixed(1).replace(/\.0$/, '')}%`;

function Tile({ label, value, children }) {
  return (
    <div className="stat-tile">
      <span className="stat-tile__label">{label}</span>
      <strong className="stat-tile__value">{value}</strong>
      <span className="stat-tile__meta">{children}</span>
    </div>
  );
}

/** A month that saves when you leave it, so a half-typed year isn't saved. */
function MonthField({ value, onCommit, label, hint }) {
  const id = useId();
  const [draft, setDraft] = useState(null);
  const shown = draft ?? value ?? '';
  const ok = shown === '' || (isMonthKey(shown) && shown.startsWith('20'));
  const commit = () => {
    if (draft === null || !ok) return;
    setDraft(null);
    if ((draft || null) !== (value ?? null)) onCommit(draft || null);
  };
  return (
    <SettingField id={id} label={label} hint={hint}>
      <input id={id} type="month" className="pc-select prop-month" value={shown} aria-invalid={!ok || undefined}
        aria-describedby={hint ? `${id}-hint` : undefined} onChange={e => setDraft(e.target.value)} onBlur={commit} />
    </SettingField>
  );
}

function dealText(deal, ends) {
  if (deal.away === null) return 'If your deal ended now';
  if (deal.away <= 0) return `Your deal ended in ${monthLabel(ends)}, so you may be on your lender’s standard rate. On a new deal now`;
  return `Your deal ends in ${durationText(deal.away)} (${monthLabel(ends)}). By then`;
}

export default function OwningHome({ plan, spending, settings, today, onSave }) {
  const thisMonth = toMonthKey(today ?? new Date());
  const p = withDefaults(plan);
  const field = { plan, onSave };
  const paidOff = p.own_owed === 0;
  const mortgage = currentMortgage(p);
  const deal = mortgage && nextDeal(p, mortgage, thisMonth);
  const payment = mortgage?.payment ?? 0;
  const jobs = jobsPlan(p.own_jobs, p.own_jobs_saved, thisMonth);
  const total = ownCosts(p, payment, jobs.monthly);
  const costsKnown = paidOff || mortgage !== null;
  const net = (Number(settings.monthly_net_income) || 0) + p.partner_net_monthly;
  const otherSpending = spending ? Math.max(0, spending.average - spending.housing) : null;
  const left = costsKnown && otherSpending !== null && net > 0 ? net - total - otherSpending : null;
  const edit = (name, label) => <PlanNumber {...field} name={name} label={label} />;
  const share = p.own_value !== undefined && p.own_owed !== undefined ? p.own_value - p.own_owed : null;

  return (
    <>
      <section aria-label="Your home at a glance" className="prop-tiles">
        <Tile label="Your share" value={share === null ? '—' : formatGBP(share)}>
          {share === null ? 'Needs its value and what you owe.'
            : p.own_value > 0 ? `${pct((share / p.own_value) * 100)} of a ${formatGBP(p.own_value)} home.` : 'Its value less what you owe.'}
        </Tile>
        <Tile label="Mortgage a month" value={costsKnown ? formatGBP(payment) : '—'}>
          {paidOff ? 'Paid off.' : mortgage ? `Paid off by ${monthLabel(shiftMonth(thisMonth, mortgage.monthsLeft))}.` : 'Needs what you owe, your rate and the years left.'}
        </Tile>
        <Tile label="On your next deal" value={deal ? formatGBP(deal.payment) : '—'}>
          {!deal ? (paidOff ? 'No mortgage to renew.' : 'Needs your mortgage details.')
            : deal.owed === 0 ? 'Paid off before the deal ends.'
              : `${formatGBP(deal.change, { signed: true })} a month at ${p.own_new_rate_pct}%.`}
        </Tile>
        <Tile label="Home costs a month" value={costsKnown ? formatGBP(total) : '—'}>
          {!costsKnown ? 'Needs your mortgage details.'
            : net > 0 ? `${pct((total / net) * 100)} of take-home, with big jobs.` : 'With bills, upkeep and big jobs.'}
        </Tile>
      </section>

      <section className="dash-card" aria-labelledby="own-mortgage-title">
        <h2 id="own-mortgage-title" className="dash-card__title">Your home and mortgage</h2>
        <p className="dash-card__subtitle">For a repayment mortgage. Your lender’s app or last statement has the figures.</p>
        <div className="prop-fields prop-fields--row">
          <PlanField {...field} name="own_value" label="What it’s worth" hint="Your best guess today" />
          <PlanField {...field} name="own_owed" label="Still owed" hint="£0 if it’s paid off" />
          <PlanField {...field} name="own_rate_pct" label="Your rate now" money={false} suffix="%" min={0} max={25} />
          <PlanField {...field} name="own_years_left" label="Time left" money={false} suffix="years" min={0} max={50} hint="Such as 22.5" />
          <PlanField {...field} name="own_overpayment_monthly" label="Overpay a month" hint="Fixed deals often limit this to 10% of the loan a year" />
        </div>
        {mortgage && (
          <p className="inv-headline" aria-live="polite">
            At this rate you’d pay another <strong>{formatGBP(mortgage.interestLeft)}</strong> of interest and finish in {durationText(mortgage.monthsLeft)}.
            {p.own_overpayment_monthly > 0 && ` Overpaying saves ${formatGBP(mortgage.interestSaved)} of interest${mortgage.monthsSaved > 0 ? ` and finishes ${durationText(mortgage.monthsSaved)} early` : ''}.`}
          </p>
        )}
      </section>

      {!paidOff && (
        <section className="dash-card" aria-labelledby="own-deal-title">
          <h2 id="own-deal-title" className="dash-card__title">When your deal ends</h2>
          <div className="prop-fields">
            <MonthField label="Deal ends" value={plan.own_deal_ends} onCommit={v => onSave({ own_deal_ends: v })} hint="Many lenders let you line up a new deal a few months early" />
            <PlanField {...field} name="own_new_rate_pct" label="New rate" money={false} suffix="%" min={0} max={25}
              hint={plan.own_new_rate_pct == null ? 'About average in December 2026: use a rate you’re offered' : null} />
          </div>
          {!deal ? <p className="pay-empty prop-source">Add your mortgage above to see the new payment.</p>
            : deal.owed === 0 ? <p className="inv-headline">You’ll have paid the mortgage off before your deal ends.</p> : (
              <>
                <p className="inv-headline" aria-live="polite">
                  {dealText(deal, p.own_deal_ends)}, you’d owe <strong>{formatGBP(deal.owed)}</strong>
                  {deal.loanToValue !== null && ` (${pct(deal.loanToValue)} of its value today)`} and pay <strong>{formatGBP(deal.payment)}</strong> a month,{' '}
                  {Math.abs(deal.change) < 0.5 ? 'the same as now.' : `${formatGBP(Math.abs(deal.change))} ${deal.change > 0 ? 'more' : 'less'} than now.`}
                </p>
                <div className="pay-table-wrap">
                  <table className="pay-table prop-rates">
                    <caption className="pay-sr-only">New monthly payment at different rates</caption>
                    <thead><tr><th scope="col">New rate</th><th scope="col" className="num">Mortgage a month</th><th scope="col" className="num">Against now</th></tr></thead>
                    <tbody>
                      {deal.rates.map(r => (
                        <tr key={r.step}>
                          <th scope="row">{r.rate}%{r.step === 0 && <span className="pay-table__tag">Yours</span>}</th>
                          <td className="num">{formatGBP(r.payment)}</td>
                          <td className="num">{formatGBP(r.change, { signed: true })}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            )}
        </section>
      )}

      <BigJobs plan={plan} p={p} jobs={jobs} thisMonth={thisMonth} onSave={onSave} />

      <section className="dash-card" aria-labelledby="own-costs-title">
        <h2 id="own-costs-title" className="dash-card__title">What it costs a month</h2>
        <p className="dash-card__subtitle">Bills start as rough guesses: put in your own.</p>
        <table className="pay-table prop-costs">
          <caption className="pay-sr-only">What your home costs a month</caption>
          <tbody>
            <Row label="Mortgage">{costsKnown ? formatGBP(payment) : '—'}</Row>
            {mortgage && p.own_overpayment_monthly > 0 && <Row label="Overpayment">{formatGBP(p.own_overpayment_monthly)}</Row>}
            <Row label="Council tax">{edit('own_council_tax_monthly', 'Council tax')}</Row>
            <Row label="Energy, water and broadband">{edit('own_utilities_monthly', 'Energy, water and broadband')}</Row>
            <Row label="Buildings and contents insurance">{edit('own_insurance_monthly', 'Buildings and contents insurance')}</Row>
            <Row label="Service charge and ground rent" note="Mostly flats">{edit('own_service_charge_monthly', 'Service charge and ground rent')}</Row>
            <Row label="Small repairs and servicing" note="Such as a yearly boiler service">{edit('own_repairs_monthly', 'Small repairs and servicing')}</Row>
            <Row label="Put by for big jobs">{formatGBP(jobs.monthly)}</Row>
            <Row label="Total a month" total>{costsKnown ? formatGBP(total) : '—'}</Row>
          </tbody>
        </table>
        {left !== null && (
          <>
            <p className="inv-headline">
              After your home and other spending, you’d have <strong className={left < 0 ? 'pay-down' : 'pay-up'}>{formatGBP(left)}</strong> a month
              {left < 0 ? ': more going out than coming in.' : ' to save or spend.'}
            </p>
            <p className="pc-field__hint">
              From {formatGBP(net)} take-home and {formatGBP(otherSpending)} of other spending.{' '}
              {spending.housing > 0 ? `Your ${formatGBP(spending.housing)} a month of housing spending is left out, so the home isn’t counted twice.`
                : 'No housing category was found in your spending, so some home costs may be counted twice.'}
            </p>
          </>
        )}
        <div className="prop-fields">
          <PlanField {...field} name="partner_net_monthly" label="Partner’s monthly take-home" hint="If you share the costs" />
        </div>
      </section>
    </>
  );
}
