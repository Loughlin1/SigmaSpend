// What this home costs against renting, for however long you'd stay.
import PlanField from './PlanField';
import { formatGBP } from '../../dashboard/utils/dashboard';
import { rentOrBuy, rentOrBuyRange } from '../propertyMath';

const LOOK_AHEAD = 30;
const yearsText = (n) => `${n} ${n === 1 ? 'year' : 'years'}`;

// These rest on guesses, so big gaps show to the nearest £1,000.
const about = (gap) => (Math.abs(gap) < 1000 ? 'less than £1,000' : `about ${formatGBP(Math.round(Math.abs(gap) / 1000) * 1000)}`);
const winner = (gap) => (gap >= 0 ? 'Buying' : 'Renting');

export default function RentOrBuy({ plan, p, home, starts, onSave }) {
  const field = { plan, onSave };
  const rows = p.rent_monthly > 0 ? rentOrBuy(home, p, Math.max(LOOK_AHEAD, p.stay_years)) : null;
  const chosen = rows?.[p.stay_years - 1];
  const gap = chosen ? chosen.rent - chosen.buy : 0; // above 0 when buying is cheaper
  const range = rows ? rentOrBuyRange(home, p, p.stay_years) : [];
  const other = range.find(r => winner(r.gap) !== winner(gap));
  const turning = rows?.find(r => r.buy <= r.rent)?.year;
  const shown = rows && [...new Set([1, 2, 3, 5, 10, 20, 30, p.stay_years])].sort((a, b) => a - b).map(y => rows[y - 1]);

  return (
    <section className="dash-card" aria-labelledby="prop-rent-title">
      <h2 id="prop-rent-title" className="dash-card__title">Rent or buy?</h2>
      <p className="dash-card__subtitle">This home against renting one, if you moved out after a number of years.</p>
      <div className="prop-fields prop-fields--row">
        <PlanField {...field} name="rent_monthly" label="Rent a month" fallback={starts.rent_monthly}
          hint={plan.rent_monthly == null && starts.rent_monthly ? 'Starts at your average rent' : 'For a similar home, without bills'} />
        <PlanField {...field} name="stay_years" label="Years you’d stay" money={false} suffix="years" min={1} max={40} integer />
        <PlanField {...field} name="rent_growth_pct" label="Rent rises a year" money={false} suffix="%" min={-20} max={20}
          hint="A guess. The costs of owning rise with it" />
        <PlanField {...field} name="savings_return_pct" label="Return on savings" money={false} suffix="%" min={-20} max={20}
          hint="A guess: what your deposit could earn if you rent" />
        <PlanField {...field} name="selling_costs_pct" label="Cost of selling" money={false} suffix="% of price" min={0} max={20}
          hint="A guess, for the agent and solicitor" />
      </div>
      {!rows ? <p className="pay-empty prop-source">Add a rent to compare.</p> : (
        <>
          <p className="inv-headline" aria-live="polite">
            Over {yearsText(p.stay_years)}, <strong>{winner(gap).toLowerCase()}</strong> works out <strong>{about(gap)}</strong> cheaper.{' '}
            {turning === undefined ? `Renting stays cheaper for at least ${yearsText(rows.length)}.`
              : turning === 1 ? 'Buying is cheaper from the first year.' : `Buying starts to win if you stay ${yearsText(turning)}.`}
          </p>
          <div className="pay-table-wrap">
            <table className="pay-table prop-rates">
              <caption className="pay-sr-only">Cost of buying and renting by years stayed</caption>
              <thead>
                <tr>
                  <th scope="col">If you stay</th><th scope="col" className="num">Buying costs</th>
                  <th scope="col" className="num">Renting costs</th><th scope="col">Cheaper</th>
                </tr>
              </thead>
              <tbody>
                {shown.map(r => (
                  <tr key={r.year}>
                    <th scope="row">{yearsText(r.year)}{r.year === p.stay_years && <span className="pay-table__tag">Yours</span>}</th>
                    <td className="num">{formatGBP(r.buy)}</td>
                    <td className="num">{formatGBP(r.rent)}</td>
                    <td>{r.buy <= r.rent ? 'Buying' : 'Renting'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <h3 className="prop-subtitle">If home values grow differently</h3>
          <p className="prop-source">
            {other ? `This depends on your guess: ${winner(other.gap).toLowerCase()} wins over ${yearsText(p.stay_years)} if home values ${other.growth === 0 ? 'stay flat' : `${other.growth > 0 ? 'grow' : 'fall'} ${Math.abs(other.growth)}% a year`}.`
              : `${winner(gap)} still wins over ${yearsText(p.stay_years)} in each of these.`}
          </p>
          <div className="pay-table-wrap">
            <table className="pay-table prop-rates">
              <caption className="pay-sr-only">Rent or buy at different home value growth</caption>
              <thead><tr><th scope="col">Home values a year</th><th scope="col">Cheaper</th><th scope="col" className="num">By</th></tr></thead>
              <tbody>
                {range.map(r => (
                  <tr key={r.growth}>
                    <th scope="row">{r.growth === 0 ? 'Flat' : `${r.growth > 0 ? '+' : '−'}${Math.round(Math.abs(r.growth) * 100) / 100}%`}{r.yours && <span className="pay-table__tag">Yours</span>}</th>
                    <td>{winner(r.gap)}</td>
                    <td className="num">{about(r.gap)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="pc-field__hint">
            What you’d be out of pocket: for buying, everything paid less what you’d get back by selling; for renting, the rent
            less what your deposit and any monthly saving would earn. Below £0 means you’d come out ahead. Council tax and energy
            are left out, as you’d pay them either way. Uses the interest rate and home value growth set under “The mortgage over time”.
          </p>
        </>
      )}
    </section>
  );
}
