// The price you could reach as your savings grow, on today's pay, rates and prices.
import PlanField from './PlanField';
import { formatGBP } from '../../dashboard/utils/dashboard';
import { pricesLater, roundPrice } from '../propertyMath';

const when = (year) => (year === 0 ? 'Now' : `In ${year} ${year === 1 ? 'year' : 'years'}`);
const price = (v) => (v === null ? '—' : formatGBP(roundPrice(v)));

export default function WhenCouldI({ plan, p, people, saving, usualSaving, onSave }) {
  return (
    <section className="dash-card" aria-labelledby="prop-when-title">
      <h2 id="prop-when-title" className="dash-card__title">When could I afford it?</h2>
      <p className="dash-card__subtitle">What you could pay as your savings grow.</p>
      <div className="prop-fields">
        <PlanField plan={plan} onSave={onSave} name="saving_monthly" label="Saving a month" fallback={usualSaving}
          hint={plan.saving_monthly == null
            ? 'Starts at what you’ve put into the savings ticked above, averaged over 12 months'
            : `You’ve been putting in ${formatGBP(usualSaving)} a month`} />
      </div>
      <div className="pay-table-wrap prop-later">
        <table className="pay-table">
          <caption className="pay-sr-only">Prices you could reach</caption>
          <thead>
            <tr>
              <th scope="col">When</th><th scope="col" className="num">Cash to use</th>
              <th scope="col" className="num">Comfortable price</th><th scope="col" className="num">Most you could borrow for</th>
            </tr>
          </thead>
          <tbody>
            {pricesLater(p, people, saving).map(r => (
              <tr key={r.year}>
                <th scope="row">{when(r.year)}</th>
                <td className="num">{formatGBP(r.cash)}</td>
                <td className="num"><strong>{price(r.comfortable)}</strong></td>
                <td className="num">{price(r.lender)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="pc-field__hint">Uses today’s pay, mortgage rate and home prices, and no interest on your savings. If prices rise, the same home will cost more by then.</p>
    </section>
  );
}
