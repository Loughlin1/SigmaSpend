// The headline: the most you could pay, and what's holding it back.
import { formatGBP } from '../../dashboard/utils/dashboard';
import { buyingCosts, roundPrice } from '../propertyMath';

const REASONS = {
  monthly: (p) => `Held back by monthly cost: the home would take ${p.home_share_pct}% of your take-home pay.`,
  spending: () => 'Held back by your other spending: a dearer home would leave you short each month.',
  income: (p) => `Held back by income: lenders are assumed to lend ${p.income_multiple} times it.`,
  deposit: (p) => `Held back by cash: it has to cover a ${p.min_deposit_pct}% deposit and the buying costs.`,
};

function Tile({ label, value, children }) {
  return (
    <div className="stat-tile">
      <span className="stat-tile__label">{label}</span>
      <strong className="stat-tile__value">{value}</strong>
      <span className="stat-tile__meta">{children}</span>
    </div>
  );
}

const round = (n) => Math.round(n * 100) / 100;

export default function Affordability({ people, prices, atHigherRate, p }) {
  const { lender, comfortable, heldBackBy } = prices;
  const partnerMissing = p.partner_gross_yearly > 0 && !(p.partner_net_monthly > 0);
  const reason = (key) => (lender === 0
    ? `Your cash doesn’t cover the costs of buying, about ${formatGBP(buyingCosts(0, p).total)} before any deposit.`
    : REASONS[heldBackBy[key]](p));
  return (
    <section aria-label="What you could afford" className="prop-tiles">
      <Tile label="Comfortable price" value={comfortable === null ? '—' : formatGBP(roundPrice(comfortable))}>
        {comfortable === null ? 'Needs your pay before and after tax.' : reason('comfortable')}
        {roundPrice(comfortable) > 0 && (roundPrice(atHigherRate.price) < roundPrice(comfortable)
          ? ` If your rate were ${round(atHigherRate.rate)}%, it would be ${formatGBP(roundPrice(atHigherRate.price))}.`
          : ` It would still be comfortable at a rate of ${round(atHigherRate.rate)}%.`)}
        {comfortable !== null && partnerMissing && ' Too low until you add your partner’s take-home.'}
      </Tile>
      <Tile label="Most you could borrow for" value={lender === null ? '—' : formatGBP(roundPrice(lender))}>
        {lender === null ? 'Needs your pay before tax.' : reason('lender')}
      </Tile>
      <Tile label="Largest mortgage" value={people.gross > 0 ? formatGBP(people.maxLoan) : '—'}>
        {people.gross > 0 ? `From ${formatGBP(people.gross)} a year before tax.` : 'Needs your pay before tax.'}
      </Tile>
      <Tile label="Cash to use" value={formatGBP(people.cash)}>
        For the deposit and all the buying costs{p.keep_back > 0 && `, after keeping back ${formatGBP(p.keep_back)}`}.
      </Tile>
    </section>
  );
}
