// The estimate: what's owed or due back, how it was worked out, and what it leaves out.
import Term from '../../../components/ui/Term';
import { dayLabel } from '../../investments/investmentMath';
import { pounds } from '../../pay/payslipUtils';
import { MEANINGS, lineLabel, monthRanges } from '../taxUtils';

function Warnings({ data }) {
  const { is_over: isOver, months_without_payslip: missing, pay } = data;
  const notes = [];
  if (!isOver) {
    notes.push('This tax year isn’t over. A full year’s allowances are set against your income so far, so this can look like a refund until the year ends.');
  }
  if (!pay.length) notes.push('There are no payslips in this tax year, so any pay and the tax taken from it aren’t counted.');
  else if (missing.length) notes.push(`No payslips with a pay date from ${monthRanges(missing)}. If you were paid then, add them on the Pay page.`);
  return notes.map(n => <p key={n} className="tax-note tax-note--warn">{n}</p>);
}

export default function TaxEstimate({ data }) {
  const { estimate, tax_year: taxYear } = data;
  if (!estimate) {
    return (
      <section className="dash-card" aria-labelledby="tax-estimate-title">
        <h2 id="tax-estimate-title" className="dash-card__title">Estimate for {taxYear}</h2>
        <p className="pay-empty">There’s no estimate for this year because its tax rates aren’t in the app. Your figures are still listed below.</p>
      </section>
    );
  }
  const { owed } = estimate;
  const tiles = [
    ['owed', owed < 0 ? 'Due back to you' : 'You owe', Math.abs(owed), data.is_over ? null : 'so far'],
    ['income_tax', 'Income tax', estimate.income_tax],
    ['gains_tax', 'Capital Gains Tax', estimate.gains_tax],
    ['tax_paid', <Term key="t" meaning={MEANINGS.tax_paid}>Already paid (PAYE)</Term>, estimate.tax_paid],
  ];
  return (
    <section className="dash-card" aria-labelledby="tax-estimate-title">
      <header className="dash-card__header">
        <div>
          <h2 id="tax-estimate-title" className="dash-card__title">Estimate for {taxYear}</h2>
          <p className="dash-card__subtitle">
            Uses the rates for England, Wales and Northern Ireland. File your return online and pay by {dayLabel(data.file_by)}.
          </p>
        </div>
      </header>
      <Warnings data={data} />
      <dl className="payslip-totals">
        {tiles.map(([key, label, value, sub]) => (
          <div key={key} className={key === 'owed' ? 'tax-owed' : undefined}>
            <dt>{label}</dt>
            <dd>{pounds(value)}{sub && <span>{sub}</span>}</dd>
          </div>
        ))}
      </dl>
      <details className="tax-working">
        <summary>How this is worked out</summary>
        <div className="pay-table-wrap">
          <table className="pay-table" aria-label="How the estimate is worked out">
            <thead>
              <tr><th scope="col">Part</th><th scope="col" className="num">Amount</th><th scope="col" className="num">Rate</th><th scope="col" className="num">Tax</th></tr>
            </thead>
            <tbody>
              <tr>
                <th scope="row"><Term meaning={MEANINGS.personal_allowance}>Personal allowance</Term></th>
                <td className="num">{pounds(estimate.personal_allowance)}</td><td className="num">0%</td><td className="num">{pounds(0)}</td>
              </tr>
              {estimate.lines.map((l, i) => (
                <tr key={i}>
                  <th scope="row">{lineLabel(l)}</th>
                  <td className="num">{pounds(l.amount)}</td><td className="num">{l.rate}%</td><td className="num">{pounds(l.tax)}</td>
                </tr>
              ))}
              <tr><th scope="row" colSpan={3}>Already paid through PAYE</th><td className="num">{pounds(-estimate.tax_paid)}</td></tr>
              <tr className="tax-total"><th scope="row" colSpan={3}>{owed < 0 ? 'Due back to you' : 'You owe'}</th><td className="num">{pounds(Math.abs(owed))}</td></tr>
            </tbody>
          </table>
        </div>
      </details>
      <p className="tax-note">
        This is an estimate, not tax advice. It leaves out National Insurance on self-employed profits, student loan
        repayments, the High Income Child Benefit Charge, Marriage Allowance, Gift Aid, tax relief on personal pensions,
        losses from earlier years, and tax you’ve already paid outside PAYE. Gains are taxed at the rates for shares, not property.
      </p>
    </section>
  );
}
