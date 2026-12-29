// src/features/property/propertyMath.js
// Pure calculations for the Property page: purchase tax, buying and owning costs, mortgage
// payments, and the most you could pay for a home. UK rules, checked in December 2026:
//   gov.uk/stamp-duty-land-tax/residential-property-rates
//   gov.wales/land-transaction-tax-rates-and-bands
//   revenue.scot/taxes/land-buildings-transaction-tax
//   gov.uk/guidance/hm-land-registry-registration-services-fees
// Left out: the 2% Stamp Duty surcharge for buyers living outside the UK, and leases.

import { leafFlows, netSpend } from '../../utils/spending';

export const NATIONS = [
  { key: 'england', label: 'England or Northern Ireland', tax: 'Stamp Duty' },
  { key: 'scotland', label: 'Scotland', tax: 'Land and Buildings Transaction Tax' },
  { key: 'wales', label: 'Wales', tax: 'Land Transaction Tax' },
];

export const BUYERS = [
  { key: 'first_time', label: 'First-time buyer' },
  { key: 'mover', label: 'Moving home' },
  { key: 'additional', label: 'Buying an additional home' },
];

/** Starting values, used for anything not chosen. Costs are rough guesses to replace with quotes. */
export const DEFAULTS = {
  nation: 'england',
  buyer: 'first_time',
  other_cash: 0,
  sale_proceeds: 0,
  keep_back: 0,
  partner_gross_yearly: 0,
  partner_net_monthly: 0,
  debts_monthly: 0,
  income_multiple: 4.5,
  min_deposit_pct: 10,
  rate_pct: 5.9, // average 2 and 5-year fixes, December 2026
  term_years: 30,
  overpayment_monthly: 0,
  home_share_pct: 40,
  legal_fees: 1800,
  survey_fee: 600,
  mortgage_fees: 1000,
  moving_costs: 1000,
  furnishing: 0,
  council_tax_monthly: 200,
  utilities_monthly: 220,
  insurance_monthly: 25,
  service_charge_monthly: 0,
  maintenance_pct: 1,
  current_home_monthly: 0,
  growth_pct: 2,
  // Renting instead
  rent_growth_pct: 3,
  stay_years: 5,
  savings_return_pct: 4,
  selling_costs_pct: 2,
  // A home you own
  own_overpayment_monthly: 0,
  own_new_rate_pct: 5.9,
  own_council_tax_monthly: 200,
  own_utilities_monthly: 220,
  own_insurance_monthly: 25,
  own_service_charge_monthly: 0,
  own_repairs_monthly: 50,
  own_jobs_saved: 0,
};

/** The saved choices with a starting value for everything not chosen: `starts` (worked out from
 * your own figures, see startingValues), then DEFAULTS. */
export function withDefaults(plan = {}, starts = {}) {
  const chosen = Object.entries(plan ?? {}).filter(([, v]) => v !== null && v !== undefined);
  return { ...DEFAULTS, ...starts, ...Object.fromEntries(chosen) };
}

/** Prices are estimates, so they show in whole thousands: down, to stay within what fits. */
export const roundPrice = (price) => Math.floor((price ?? 0) / 1000) * 1000;

/** What you'd have after selling the home entered under "I own a home": its value less the cost
 * of selling and what's still owed, below zero when it wouldn't clear the mortgage. Null until
 * its value and what's owed are known. */
export function saleProceeds(plan) {
  const p = withDefaults(plan);
  if (!(p.own_value > 0) || p.own_owed === undefined) return null;
  return Math.round(p.own_value * (1 - p.selling_costs_pct / 100) - p.own_owed);
}

/**
 * Starting values that come from your spending: three months of it kept back for emergencies,
 * and what you pay for housing now, which stops when you move. Keeping your current home
 * (buying an additional one) stops nothing.
 */
export function startingValues(spending, buyer = DEFAULTS.buyer) {
  if (!spending) return {};
  return {
    keep_back: Math.round((spending.average * 3) / 100) * 100,
    current_home_monthly: buyer === 'additional' ? 0 : Math.round(spending.housing ?? 0),
    ...(spending.rent > 0 && { rent_monthly: Math.round(spending.rent) }),
  };
}

// ── Purchase tax ────────────────────────────────────────────────────────────
// Each band is [up to, % on the part inside it].
const TOP = Infinity;
const BANDS = {
  england: [[125_000, 0], [250_000, 2], [925_000, 5], [1_500_000, 10], [TOP, 12]],
  scotland: [[145_000, 0], [250_000, 2], [325_000, 5], [750_000, 10], [TOP, 12]],
  wales: [[225_000, 0], [400_000, 6], [750_000, 7.5], [1_500_000, 10], [TOP, 12]],
};
const ENGLAND_FIRST_TIME = [[300_000, 0], [500_000, 5]];
const ENGLAND_FIRST_TIME_CAP = 500_000;
const SCOTLAND_FIRST_TIME = [[175_000, 0], ...BANDS.scotland.slice(1)];
const WALES_HIGHER = [[180_000, 5], [250_000, 8.5], [400_000, 10], [750_000, 12.5], [1_500_000, 15], [TOP, 17]];
const ADDITIONAL_FROM = 40_000; // cheaper additional homes don't pay the higher rates
const ENGLAND_SURCHARGE = 5;
const SCOTLAND_SURCHARGE = 8;

function bandsFor(price, nation, buyer) {
  if (buyer === 'additional' && price >= ADDITIONAL_FROM) {
    if (nation === 'wales') return WALES_HIGHER;
    const extra = nation === 'scotland' ? SCOTLAND_SURCHARGE : ENGLAND_SURCHARGE;
    return BANDS[nation].map(([to, pct]) => [to, pct + extra]);
  }
  if (buyer === 'first_time' && nation === 'england' && price <= ENGLAND_FIRST_TIME_CAP) return ENGLAND_FIRST_TIME;
  if (buyer === 'first_time' && nation === 'scotland') return SCOTLAND_FIRST_TIME;
  return BANDS[nation];
}

/** Tax on buying a home, in whole pounds (rounded down, as the tax offices do). */
export function purchaseTax(price, nation = 'england', buyer = 'mover') {
  let from = 0;
  let tax = 0;
  for (const [to, pct] of bandsFor(price, nation, buyer)) {
    if (price <= from) break;
    tax += (Math.min(price, to) - from) * pct;
    from = to;
  }
  return Math.floor(tax / 100 + 1e-6);
}

/** Fee to register the new owner online. These are HM Land Registry's (England and Wales),
 * used as a guide elsewhere. */
export function registrationFee(price) {
  const [, fee] = [[80_000, 20], [100_000, 40], [200_000, 100], [500_000, 150], [1_000_000, 295], [TOP, 500]]
    .find(([to]) => price <= to);
  return fee;
}

/** Everything to pay on top of the price. */
export function buyingCosts(price, plan) {
  const p = withDefaults(plan);
  const tax = purchaseTax(price, p.nation, p.buyer);
  const registration = registrationFee(price);
  return {
    tax,
    registration,
    total: tax + registration + p.legal_fees + p.survey_fee + p.mortgage_fees + p.moving_costs + p.furnishing,
  };
}

/** What a home costs a month to own, before the mortgage. */
export function owningCosts(price, plan) {
  const p = withDefaults(plan);
  const maintenance = (price * p.maintenance_pct) / 100 / 12;
  return {
    maintenance,
    total: maintenance + p.council_tax_monthly + p.utilities_monthly + p.insurance_monthly + p.service_charge_monthly,
  };
}

// ── Mortgage ────────────────────────────────────────────────────────────────
/** Monthly payment on a repayment mortgage. */
export function monthlyPayment(loan, ratePct, years) {
  const months = years * 12;
  if (!(loan > 0) || !(months > 0)) return 0;
  const r = ratePct / 100 / 12;
  return r === 0 ? loan / months : (loan * r) / (1 - (1 + r) ** -months);
}

/**
 * The mortgage year by year at one rate: [{ year, owed, interest, paid }], where interest and
 * paid are running totals. Also the months it takes, which overpaying shortens.
 */
export function mortgageSchedule({ loan, ratePct, years, overpayment = 0 }) {
  const r = ratePct / 100 / 12;
  const payment = monthlyPayment(loan, ratePct, years) + overpayment;
  let owed = Math.max(0, loan);
  let interest = 0;
  let paid = 0;
  let months = 0;
  const points = [{ year: 0, owed, interest, paid }];
  for (let m = 1; m <= years * 12; m += 1) {
    if (owed > 0) {
      const charge = owed * r;
      const pay = Math.min(payment, owed + charge);
      owed = owed + charge - pay;
      if (owed < 0.005) owed = 0; // rounding left at the end
      interest += charge;
      paid += pay;
      months = m;
    }
    if (m % 12 === 0) points.push({ year: m / 12, owed, interest, paid });
  }
  return { points, months, interest, paid };
}

// ── What you could afford ───────────────────────────────────────────────────
/** Largest whole-pound price from 0 to `most` that passes; everything below it must pass too. */
function highestPrice(passes, most) {
  if (!passes(0)) return 0;
  let low = 0;
  let high = Math.ceil(most);
  while (low < high) {
    const mid = Math.ceil((low + high) / 2);
    if (passes(mid)) low = mid;
    else high = mid - 1;
  }
  return low;
}

/** Yearly income, take-home, cash and the most a lender might lend, for the household.
 * `otherSpending` is what you spend a month besides housing; null when it isn't known. */
export function household({ plan, monthlyGross, monthlyNet, accountsTotal = 0, otherSpending = null }) {
  const p = withDefaults(plan);
  const gross = (Number(monthlyGross) || 0) * 12 + p.partner_gross_yearly;
  const net = (Number(monthlyNet) || 0) + p.partner_net_monthly;
  const sale = p.buyer === 'mover' ? p.sale_proceeds : 0;
  const spare = accountsTotal + p.other_cash + sale - p.keep_back;
  return {
    gross,
    net,
    spare, // below zero until the emergency fund is full
    cash: Math.max(0, spare),
    // Lenders take regular debts off what they'll lend. Each does it differently: this takes
    // them off your income first.
    maxLoan: Math.max(0, gross - p.debts_monthly * 12) * p.income_multiple,
    homeBudget: (net * p.home_share_pct) / 100,
    // What's really there for a home once everything else you spend is paid.
    afterSpending: otherSpending === null ? null : Math.max(0, net - otherSpending - p.overpayment_monthly),
  };
}

/** Cash needed to buy at a price when you borrow as much as you're allowed to. */
export function leastCash(price, plan, maxLoan) {
  const p = withDefaults(plan);
  const deposit = Math.max((price * p.min_deposit_pct) / 100, price - maxLoan);
  return deposit + buyingCosts(price, p).total;
}

/**
 * The most you could pay, putting in all your cash:
 *   lender: held back by what lenders lend and the smallest deposit
 *   comfortable: also keeps the monthly cost of the home within your chosen share of take-home,
 *     and within what your other spending leaves
 * `heldBackBy` says what stops each going higher: 'deposit', 'income', 'monthly' (the share) or
 * 'spending'.
 * Either is null without the income it needs.
 */
export function affordablePrices(plan, { gross, net, cash, maxLoan, homeBudget, afterSpending = null }) {
  const p = withDefaults(plan);
  const budget = Math.min(homeBudget, afterSpending ?? Infinity);
  const most = cash + maxLoan;
  const canBuy = (price) => leastCash(price, p, maxLoan) <= cash;
  const canPay = (price) => {
    const loan = Math.max(0, price + buyingCosts(price, p).total - cash);
    return monthlyPayment(loan, p.rate_pct, p.term_years) + owningCosts(price, p).total <= budget;
  };
  const lender = gross > 0 ? highestPrice(canBuy, most) : null;
  const comfortable = gross > 0 && net > 0 ? highestPrice(price => canBuy(price) && canPay(price), most) : null;
  const next = (lender ?? 0) + 1;
  const lenderBy = (next * p.min_deposit_pct) / 100 >= next - maxLoan ? 'deposit' : 'income';
  return {
    lender,
    comfortable,
    heldBackBy: {
      lender: lenderBy,
      comfortable: comfortable === null || comfortable >= lender ? lenderBy : budget < homeBudget ? 'spending' : 'monthly',
    },
  };
}

/** Everything about buying one home at `price`. */
export function homeFigures(price, plan, { gross, net, cash, maxLoan, spare = cash }) {
  const p = withDefaults(plan);
  const buying = buyingCosts(price, p);
  const owning = owningCosts(price, p);
  const mostDeposit = Math.min(price, Math.max(0, cash - buying.total));
  const deposit = Math.min(price, p.deposit ?? mostDeposit);
  const loan = price - deposit;
  const payment = monthlyPayment(loan, p.rate_pct, p.term_years);
  const monthly = payment + owning.total;
  return {
    price, buying, owning, deposit, loan, payment, monthly,
    upfront: deposit + buying.total,
    depositPct: price > 0 ? (deposit / price) * 100 : 0,
    loanToValue: price > 0 ? (loan / price) * 100 : 0,
    loanToIncome: gross > 0 ? loan / gross : null,
    shareOfNet: net > 0 ? (monthly / net) * 100 : null,
    // Problems, in pounds; 0 when there isn't one.
    cashShort: Math.max(0, deposit + buying.total - cash),
    loanOver: Math.max(0, loan - maxLoan),
    depositShort: Math.max(0, (price * p.min_deposit_pct) / 100 - deposit),
    // How much more cash would make it possible at all, filling the emergency fund first.
    stillToSave: Math.max(0, leastCash(price, p, maxLoan) - spare),
  };
}

/**
 * How a home looks against your money: `status` is 'no' (a lender or your cash rules it out),
 * 'near' (possible, but a strain), 'ok', or 'unknown' without your pay. `left` is what's over
 * each month after the home and your other spending; null when that isn't known.
 */
export function homeVerdict(home, plan, people, otherSpending = null) {
  const p = withDefaults(plan);
  const left = otherSpending !== null && people.net > 0
    ? people.net - home.monthly - p.overpayment_monthly - otherSpending : null;
  const overBudget = people.net > 0 ? Math.max(0, home.monthly - people.homeBudget) : 0;
  const usesAllCash = p.keep_back === 0 && people.cash - home.upfront < 1;
  let status = 'ok';
  if (!(people.gross > 0)) status = 'unknown';
  else if (home.cashShort > 0.5 || home.loanOver > 0.5 || home.depositShort > 0.5) status = 'no';
  else if (overBudget > 0.5 || (left !== null && left < -0.5) || usesAllCash) status = 'near';
  return { status, left, overBudget, usesAllCash };
}

/** What of a home is saved to compare: the parts that belong to the home, not to you. */
const HOME_FIELDS = [
  'nation', 'furnishing', 'council_tax_monthly', 'utilities_monthly', 'insurance_monthly', 'service_charge_monthly', 'maintenance_pct',
];
export function homeSnapshot(name, price, plan) {
  const p = withDefaults(plan);
  return { name, price, ...Object.fromEntries(HOME_FIELDS.map(k => [k, p[k]])) };
}

/** What you could pay now and in `years`, putting away `saving` a month, on today's pay and prices. */
export function pricesLater(plan, people, saving, years = [0, 1, 2, 5]) {
  return years.map(year => {
    const cash = Math.max(0, people.spare + saving * 12 * year);
    return { year, cash, ...affordablePrices(plan, { ...people, cash }) };
  });
}

/**
 * Buying `home` against renting, year by year: [{ year, buy, rent }], what each has cost by then
 * if you moved out. Both start with the cash the home needs up front and spend the same each
 * month: whichever is cheaper saves the difference, and the renter keeps the cash invested. So
 *   buying costs  = all money spent − (the home after selling costs and the mortgage + savings)
 *   renting costs = all money spent − savings
 * Council tax and energy are left out, as you'd pay them either way. Rent and the costs of
 * owning rise together.
 */
export function rentOrBuy(home, plan, years) {
  const p = withDefaults(plan);
  const rate = p.rate_pct / 100 / 12;
  const grow = (1 + p.savings_return_pct / 100) ** (1 / 12);
  const owning = home.owning.maintenance + p.insurance_monthly + p.service_charge_monthly;
  let owed = home.loan;
  let spent = home.upfront;
  let buyerSavings = 0;
  let renterSavings = home.upfront;
  const rows = [];
  for (let m = 1; m <= years * 12; m += 1) {
    const rise = (1 + p.rent_growth_pct / 100) ** Math.floor((m - 1) / 12);
    const charge = owed * rate;
    const mortgage = Math.min(owed + charge, home.payment + p.overpayment_monthly);
    owed = Math.max(0, owed + charge - mortgage);
    const buying = mortgage + owning * rise;
    const renting = p.rent_monthly * rise;
    buyerSavings = buyerSavings * grow + Math.max(0, renting - buying);
    renterSavings = renterSavings * grow + Math.max(0, buying - renting);
    spent += Math.max(buying, renting);
    if (m % 12 === 0) {
      const worth = home.price * (1 + p.growth_pct / 100) ** (m / 12);
      const sale = worth * (1 - p.selling_costs_pct / 100) - owed;
      rows.push({ year: m / 12, buy: spent - sale - buyerSavings, rent: spent - renterSavings });
    }
  }
  return rows;
}

/** Buying against renting after `years`, if home values stay flat, grow as chosen, or grow 2
 * points faster: [{ growth, yours, gap }], where a gap above zero means buying is cheaper. */
export function rentOrBuyRange(home, plan, years) {
  const mine = withDefaults(plan).growth_pct;
  return [...new Set([0, mine, Math.round((mine + 2) * 100) / 100])].sort((a, b) => a - b).map(growth => {
    const { buy, rent } = rentOrBuy(home, { ...plan, growth_pct: growth }, years).at(-1);
    return { growth, yours: growth === mine, gap: rent - buy };
  });
}

/** Year by year: what the home is worth, what's owed and what's been spent on it. */
export function ownershipOverTime(home, plan) {
  const p = withDefaults(plan);
  const schedule = mortgageSchedule({
    loan: home.loan, ratePct: p.rate_pct, years: p.term_years, overpayment: p.overpayment_monthly,
  });
  return schedule.points.map(point => {
    const worth = home.price * (1 + p.growth_pct / 100) ** point.year;
    return {
      ...point,
      worth,
      yours: worth - point.owed,
      // Money that doesn't come back: buying costs, interest and running the home (at today's prices).
      costs: home.buying.total + point.interest + home.owning.total * 12 * point.year,
    };
  });
}

/** Monthly payment if the rate were different, for rates around the chosen one. */
export function paymentsAtRates(loan, plan) {
  const p = withDefaults(plan);
  const now = monthlyPayment(loan, p.rate_pct, p.term_years);
  return [-1, 0, 1, 2, 3]
    .map(step => ({ step, rate: Math.round((p.rate_pct + step) * 100) / 100 }))
    .filter(({ rate }) => rate >= 0)
    .map(({ step, rate }) => {
      const payment = monthlyPayment(loan, rate, p.term_years);
      return { step, rate, payment, change: payment - now };
    });
}

/** Average monthly spending over the months that have any, from monthly totals keyed YYYY-MM. */
export function averageSpending(totals = {}) {
  const spent = Object.values(totals).map(t => t.expenses).filter(v => v > 0);
  return spent.length ? { average: spent.reduce((a, b) => a + b, 0) / spent.length, months: spent.length } : null;
}

const HOUSING = /housing|mortgage|\brent\b|council tax/i;
export const RENT = /\brent\b/i;

/** Average monthly spending on housing, over `months`: categories named for housing, rent,
 * mortgage or council tax (or matching `names`), and everything under them. Rows are the monthly summary's. */
export function averageHousing(rows = [], months = 0, names = HOUSING) {
  if (!months) return 0;
  const byPeriod = {};
  rows.forEach(r => { (byPeriod[r.period] ??= []).push(r); });
  const total = Object.values(byPeriod)
    .flatMap(leafFlows)
    .filter(l => !l.saving && (names.test(l.parent) || names.test(l.sub ?? '')))
    .reduce((sum, l) => sum + netSpend(l.flow), 0);
  return total / months;
}

/** What you put in a month to the savings you'd use: transactions linked to the ticked accounts,
 * and cash saving not linked to any account. Never below zero. */
export function monthlySavings(transactions = [], accountIds = [], months = 12) {
  const net = transactions
    .filter(t => (t.linked_account_id == null ? t.kind === 'saving' : accountIds.includes(t.linked_account_id)))
    .reduce((sum, t) => sum + (t.is_income ? -t.amount : t.amount), 0);
  return Math.max(0, net / months);
}

/** "8 months", "2 years 3 months". */
export function durationText(months) {
  const y = Math.floor(months / 12);
  const m = months % 12;
  const parts = [];
  if (y) parts.push(`${y} ${y === 1 ? 'year' : 'years'}`);
  if (m || !y) parts.push(`${m} ${m === 1 ? 'month' : 'months'}`);
  return parts.join(' ');
}
