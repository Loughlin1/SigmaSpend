// The buying side: what you could afford, one home against your money, what it costs, renting
// instead, what you could reach later, and homes side by side.
import Affordability from './Affordability';
import YourMoney from './YourMoney';
import HomeCosts, { HomeCard } from './HomeCosts';
import CompareHomes, { SaveHome } from './CompareHomes';
import RentOrBuy from './RentOrBuy';
import WhenCouldI from './WhenCouldI';
import MortgageOverTime from './MortgageOverTime';
import {
  affordablePrices, homeFigures, homeVerdict, household, monthlySavings, roundPrice, saleProceeds, startingValues, withDefaults,
} from '../propertyMath';

const EXAMPLE_PRICE = 250_000; // until there's enough to work out a price
const RATE_RISE = 2; // how much higher a rate to test the comfortable price at

/** The price to start from, and where it came from. */
function startingPrice({ comfortable, lender }) {
  if (roundPrice(comfortable)) return { price: roundPrice(comfortable), from: 'comfortable' };
  if (roundPrice(lender)) return { price: roundPrice(lender), from: 'lender' };
  return { price: EXAMPLE_PRICE, from: 'example' };
}

export default function BuyingHome({ plan, accounts, deposits, spending, pay, settings, onSave }) {
  const fromSale = saleProceeds(plan);
  const starts = { ...startingValues(spending, plan.buyer ?? undefined), sale_proceeds: fromSale ?? 0 };
  const p = withDefaults(plan, starts);
  // Until you choose, only cash savings count: investments may include a pension.
  const chosenIds = plan.account_ids ?? accounts.filter(a => a.kind === 'savings').map(a => a.id);
  const accountsTotal = accounts.filter(a => chosenIds.includes(a.id)).reduce((sum, a) => sum + a.balance, 0);
  // What you spend now, without the housing costs the new home replaces.
  const otherSpending = spending ? Math.max(0, spending.average - p.current_home_monthly) : null;
  const people = household({
    plan: p, accountsTotal, otherSpending, monthlyGross: settings.monthly_gross_income, monthlyNet: settings.monthly_net_income,
  });
  const prices = affordablePrices(p, people);
  const higherRate = p.rate_pct + RATE_RISE;
  const atHigherRate = { rate: higherRate, price: affordablePrices({ ...p, rate_pct: higherRate }, people).comfortable };
  const start = startingPrice(prices);
  const home = homeFigures(plan.price ?? start.price, p, people);
  const verdict = homeVerdict(home, p, people, otherSpending);
  const usualSaving = Math.round(monthlySavings(deposits, chosenIds));
  const saving = p.saving_monthly ?? usualSaving;

  return (
    <>
      <Affordability people={people} prices={prices} atHigherRate={atHigherRate} p={p} />
      <HomeCard plan={plan} p={p} home={home} verdict={verdict} people={people} savedMonthly={saving} start={start} onSave={onSave}>
        <SaveHome p={p} price={home.price} onSave={onSave} />
      </HomeCard>
      {p.homes?.length > 0 && <CompareHomes p={p} people={people} otherSpending={otherSpending} onSave={onSave} />}
      <YourMoney plan={plan} p={p} pay={pay} settings={settings} accounts={accounts} chosenIds={chosenIds}
        spending={spending} starts={starts} fromSale={fromSale} onSave={onSave} />
      <HomeCosts plan={plan} p={p} home={home} people={people} spending={spending}
        otherSpending={otherSpending} left={verdict.left} starts={starts} onSave={onSave} />
      <WhenCouldI plan={plan} p={p} people={people} saving={saving} usualSaving={usualSaving} onSave={onSave} />
      <RentOrBuy plan={plan} p={p} home={home} starts={starts} onSave={onSave} />
      <MortgageOverTime plan={plan} p={p} home={home} settings={settings} onSave={onSave} />
    </>
  );
}
