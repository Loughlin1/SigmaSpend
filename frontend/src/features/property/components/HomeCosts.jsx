// One home: HomeCard is its price and whether it's within reach; HomeCosts is what it costs to
// buy, what it costs a month and what that leaves.
import { useId } from 'react';
import PlanField, { PlanNumber } from './PlanField';
import Term from '../../../components/ui/Term';
import { formatGBP } from '../../dashboard/utils/dashboard';
import { BUYERS, NATIONS, durationText } from '../propertyMath';

const LEVY_FROM = 2_000_000;
const pct = (v) => `${v.toFixed(1).replace(/\.0$/, '')}%`;

function Choice({ label, value, options, onChange }) {
  const id = useId();
  return (
    <div className="pc-field">
      <label htmlFor={id} className="pc-field__label">{label}</label>
      <select id={id} className="pc-select" value={value} onChange={e => onChange(e.target.value)}>
        {options.map(o => <option key={o.key} value={o.key}>{o.label}</option>)}
      </select>
    </div>
  );
}

const START = {
  comfortable: { hint: 'Starts at your comfortable price', back: 'Use your comfortable price' },
  lender: { hint: 'Starts at the most you could borrow for', back: 'Use the most you could borrow for' },
  example: { hint: 'An example price, to show the costs', back: 'Use the example price' },
};

function Verdict({ home, verdict, people, savedMonthly, p }) {
  const { status, left, overBudget, usesAllCash } = verdict;
  if (status === 'unknown') {
    return <p className="prop-verdict">Add your pay before tax to see whether this is within reach.</p>;
  }
  if (status === 'no') {
    const problems = [];
    if (home.cashShort > 0.5) problems.push(`You’re ${formatGBP(home.cashShort)} short of the cash needed up front.`);
    if (home.loanOver > 0.5) problems.push(`The mortgage is ${formatGBP(home.loanOver)} more than a lender might lend you.`);
    if (home.depositShort > 0.5) problems.push(`The deposit is ${formatGBP(home.depositShort)} below ${p.min_deposit_pct}% of the price.`);
    const months = savedMonthly > 0 ? Math.ceil(home.stillToSave / savedMonthly) : null;
    return (
      <div className="prop-verdict prop-verdict--no">
        <p><strong><span aria-hidden="true">✕</span> Out of reach for now.</strong> {problems.join(' ')}</p>
        {home.stillToSave > 0.5 ? (
          <p>
            You’d need another {formatGBP(home.stillToSave)} in cash{people.spare < 0 && ', including your emergency fund'}
            {months !== null && `: about ${durationText(months)} at ${formatGBP(savedMonthly)} a month`}.
          </p>
        ) : <p>A different deposit would make it possible.</p>}
      </div>
    );
  }
  if (status === 'near') {
    const strains = [];
    if (overBudget > 0.5) strains.push(`It costs ${formatGBP(overBudget)} a month more than the ${p.home_share_pct}% of take-home you set.`);
    if (left !== null && left < -0.5) strains.push(`With your usual spending, you’d be ${formatGBP(-left)} short each month.`);
    if (usesAllCash) strains.push('It uses all the cash you’ve counted, with nothing kept back for emergencies.');
    return (
      <p className="prop-verdict prop-verdict--near">
        <strong><span aria-hidden="true">!</span> Possible, but a stretch.</strong> {strains.join(' ')}
      </p>
    );
  }
  return (
    <p className="prop-verdict prop-verdict--ok">
      <strong><span aria-hidden="true">✓</span> Within reach.</strong>{' '}
      {people.net > 0 ? 'A lender might lend this much, and the monthly cost fits your budget.' : 'A lender might lend this much.'}
    </p>
  );
}

export function Row({ label, note, children, total }) {
  return (
    <tr className={total ? 'prop-total' : undefined}>
      <th scope="row">{label}{note && <small>{note}</small>}</th>
      <td className="num">{children}</td>
    </tr>
  );
}

export function HomeCard({ plan, p, home, verdict, people, savedMonthly, start, onSave, children }) {
  const field = { plan, onSave };
  return (
    <section className="dash-card" aria-labelledby="prop-home-title">
      <h2 id="prop-home-title" className="dash-card__title">A home at {formatGBP(home.price)}</h2>
      <div className="prop-fields prop-fields--row">
        <PlanField {...field} name="price" label="Price" fallback={start.price}
          hint={plan.price == null
            ? START[start.from].hint
            : <button type="button" className="link-button" onClick={() => onSave({ price: null })}>{START[start.from].back}</button>} />
        <PlanField {...field} name="deposit" label="Deposit" fallback={Math.round(home.deposit)}
          hint={plan.deposit == null
            ? 'All your cash after buying costs'
            : <button type="button" className="link-button" onClick={() => onSave({ deposit: null })}>Use all your cash</button>} />
        <Choice label="Where" value={p.nation} options={NATIONS} onChange={v => onSave({ nation: v })} />
        <Choice label="You’re" value={p.buyer} options={BUYERS} onChange={v => onSave({ buyer: v })} />
      </div>
      <div aria-live="polite">
        <Verdict home={home} verdict={verdict} people={people} savedMonthly={savedMonthly} p={p} />
      </div>
      <dl className="prop-key">
        <div><dt>Mortgage</dt><dd>{formatGBP(home.loan)}</dd></div>
        <div><dt>Deposit</dt><dd>{pct(home.depositPct)}</dd></div>
        <div>
          <dt><Term meaning="Loan to value: the mortgage as a share of the price. Lenders offer lower rates below steps such as 90%, 75% and 60%.">Loan to value</Term></dt>
          <dd>{pct(home.loanToValue)}</dd>
        </div>
        <div>
          <dt><Term meaning="The mortgage divided by your household’s yearly pay before tax.">Times your pay</Term></dt>
          <dd>{home.loanToIncome !== null ? `${home.loanToIncome.toFixed(1)}×` : '—'}</dd>
        </div>
      </dl>
      {children}
    </section>
  );
}

export default function HomeCosts({ plan, p, home, people, spending, otherSpending, left, starts, onSave }) {
  const field = { plan, onSave };
  const nation = NATIONS.find(n => n.key === p.nation);
  const edit = (name, label) => <PlanNumber {...field} name={name} label={label} />;
  const housingFrom = plan.current_home_monthly != null || !spending ? ''
    : p.buyer === 'additional' ? ' Starts at £0, as you’d keep your current home'
      : starts.current_home_monthly > 0 ? ' Starts at your average housing spending'
        : ' None found in your spending, so add yours';

  return (
    <>
      <div className="prop-pair">
        <section className="dash-card" aria-labelledby="prop-buy-title">
          <h2 id="prop-buy-title" className="dash-card__title">Cost to buy</h2>
          <p className="dash-card__subtitle">Paid once. Fees are rough guesses: put in your quotes.</p>
          <table className="pay-table prop-costs">
            <caption className="pay-sr-only">Cost to buy</caption>
            <tbody>
              <Row label="Deposit">{formatGBP(home.deposit)}</Row>
              <Row label={nation.tax} note={p.buyer === 'first_time' && p.nation === 'wales' ? 'Wales has no first-time buyer discount' : null}>
                {formatGBP(home.buying.tax)}
              </Row>
              <Row label="Solicitor and searches">{edit('legal_fees', 'Solicitor and searches')}</Row>
              <Row label="Survey">{edit('survey_fee', 'Survey')}</Row>
              <Row label="Mortgage and broker fees">{edit('mortgage_fees', 'Mortgage and broker fees')}</Row>
              <Row label="Registering the sale" note={p.nation === 'england' || p.nation === 'wales' ? 'HM Land Registry' : 'Estimate'}>
                {formatGBP(home.buying.registration)}
              </Row>
              <Row label="Moving">{edit('moving_costs', 'Moving')}</Row>
              <Row label="Furniture and repairs">{edit('furnishing', 'Furniture and repairs')}</Row>
              <Row label="Total up front" total>{formatGBP(home.upfront)}</Row>
            </tbody>
          </table>
        </section>

        <section className="dash-card" aria-labelledby="prop-own-title">
          <h2 id="prop-own-title" className="dash-card__title">Cost to own, a month</h2>
          <p className="dash-card__subtitle">Bills are rough guesses: check the council tax band and the listing.</p>
          <table className="pay-table prop-costs">
            <caption className="pay-sr-only">Cost to own a month</caption>
            <tbody>
              <Row label="Mortgage" note={`${p.rate_pct}% over ${p.term_years} years`}>{formatGBP(home.payment)}</Row>
              <Row label="Council tax">{edit('council_tax_monthly', 'Council tax')}</Row>
              <Row label="Energy, water and broadband">{edit('utilities_monthly', 'Energy, water and broadband')}</Row>
              <Row label="Buildings and contents insurance">{edit('insurance_monthly', 'Buildings and contents insurance')}</Row>
              <Row label="Service charge and ground rent" note="Mostly flats">{edit('service_charge_monthly', 'Service charge and ground rent')}</Row>
              <Row label="Repairs and upkeep" note={`${formatGBP(home.owning.maintenance)} a month, as % of the price a year`}>
                <PlanNumber {...field} name="maintenance_pct" label="Repairs and upkeep, % of the price a year" money={false} suffix="%" min={0} max={20} />
              </Row>
              <Row label="Total a month" total note={home.shareOfNet !== null ? `${pct(home.shareOfNet)} of take-home` : null}>
                {formatGBP(home.monthly)}
              </Row>
            </tbody>
          </table>
          {p.nation === 'england' && home.price >= LEVY_FROM && (
            <p className="pc-field__hint">From April 2028, homes in England worth £2 million or more also pay a yearly surcharge of at least £2,500, not included here.</p>
          )}
        </section>
      </div>

      <section className="dash-card" aria-labelledby="prop-left-title">
        <h2 id="prop-left-title" className="dash-card__title">What you’d have left</h2>
        {left === null ? (
          <p className="pay-empty">Needs your take-home pay and at least one month of spending.</p>
        ) : (
          <>
            <p className="inv-headline">
              After the home and your usual spending, you’d have{' '}
              <strong className={left < 0 ? 'pay-down' : 'pay-up'}>{formatGBP(left)}</strong> a month{left < 0 ? ': more going out than coming in.' : ' to save or spend.'}
            </p>
            <dl className="pc-facts pc-facts--plain prop-facts">
              <div><dt>Take-home</dt><dd>{formatGBP(people.net)}</dd></div>
              <div><dt>This home</dt><dd>{formatGBP(-home.monthly)}</dd></div>
              {p.overpayment_monthly > 0 && <div><dt>Mortgage overpayment</dt><dd>{formatGBP(-p.overpayment_monthly)}</dd></div>}
              <div><dt>Your other spending{p.current_home_monthly > 0 && ', without housing'}</dt><dd>{formatGBP(-otherSpending)}</dd></div>
            </dl>
            <p className="pc-field__hint prop-source">
              Your spending averaged {formatGBP(spending.average)} a month over {spending.months === 1 ? 'the 1 month' : `the ${spending.months} months`} with
              spending in the last year. A partner’s own spending isn’t in it.
            </p>
          </>
        )}
        <div className="prop-fields">
          <PlanField {...field} name="current_home_monthly" label="Housing costs that would stop"
            fallback={starts.current_home_monthly}
            hint={`Rent or mortgage, council tax and bills you pay now, so they aren’t counted twice.${housingFrom}`} />
        </div>
      </section>
    </>
  );
}
