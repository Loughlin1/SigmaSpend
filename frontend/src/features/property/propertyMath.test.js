import { describe, it, expect } from 'vitest';
import {
  RENT, rentOrBuyRange, roundPrice, saleProceeds, homeSnapshot, homeVerdict, pricesLater, rentOrBuy, affordablePrices, averageHousing, averageSpending, monthlySavings, startingValues, buyingCosts, durationText, homeFigures, household, leastCash,
  monthlyPayment, mortgageSchedule, owningCosts, ownershipOverTime, paymentsAtRates, purchaseTax,
  registrationFee, withDefaults,
} from './propertyMath';

describe('purchaseTax', () => {
  // Worked by hand from the published bands.
  it.each([
    ['england', 'mover', 125_000, 0],
    ['england', 'mover', 295_000, 4_750], // GOV.UK's own example
    ['england', 'mover', 1_600_000, 105_750], // 2,500 + 33,750 + 57,500 + 12,000
    ['england', 'first_time', 300_000, 0],
    ['england', 'first_time', 500_000, 10_000], // GOV.UK's own example
    ['england', 'first_time', 500_001, 15_000], // over the cap: no relief at all
    ['england', 'additional', 39_999, 0],
    ['england', 'additional', 300_000, 20_000], // 5,000 + 5% of 300,000
    ['scotland', 'mover', 300_000, 4_600], // 2,100 + 2,500
    ['scotland', 'first_time', 300_000, 4_000], // £600 less
    ['scotland', 'additional', 300_000, 28_600], // + 8%
    ['wales', 'mover', 300_000, 4_500],
    ['wales', 'first_time', 300_000, 4_500], // no relief in Wales
    ['wales', 'additional', 300_000, 19_950], // 9,000 + 5,950 + 5,000
  ])('%s, %s, £%i → £%i', (nation, buyer, price, tax) => {
    expect(purchaseTax(price, nation, buyer)).toBe(tax);
  });
});

describe('costs', () => {
  it('finds the registration fee band', () => {
    expect([80_000, 80_001, 500_000, 500_001, 2_000_000].map(registrationFee)).toEqual([20, 40, 150, 295, 500]);
  });

  it('adds up buying and owning costs', () => {
    expect(buyingCosts(295_000, { buyer: 'mover' }).total).toBe(4_750 + 150 + 1800 + 600 + 1000 + 1000);
    expect(owningCosts(240_000, {})).toEqual({ maintenance: 200, total: 645 });
  });

  it('keeps a chosen zero, and uses the starting value for null', () => {
    expect(withDefaults({ legal_fees: 0, rate_pct: null })).toMatchObject({ legal_fees: 0, rate_pct: 5.9 });
  });
});

describe('mortgage', () => {
  it('works out the monthly payment', () => {
    expect(monthlyPayment(200_000, 5, 25)).toBeCloseTo(1169.18, 2);
    expect(monthlyPayment(120_000, 0, 10)).toBe(1000);
    expect(monthlyPayment(0, 5, 25)).toBe(0);
  });

  it('pays the loan off exactly over the term', () => {
    const s = mortgageSchedule({ loan: 200_000, ratePct: 5, years: 25 });
    expect(s.points).toHaveLength(26);
    expect(s.points[25].owed).toBe(0);
    expect(s.months).toBe(300);
    expect(s.paid).toBeCloseTo(1169.18 * 300, -1);
    expect(s.paid - s.interest).toBeCloseTo(200_000, 2);
  });

  it('finishes sooner and costs less with overpayments', () => {
    const plain = mortgageSchedule({ loan: 200_000, ratePct: 5, years: 25 });
    const over = mortgageSchedule({ loan: 200_000, ratePct: 5, years: 25, overpayment: 200 });
    expect(over.months).toBeLessThan(plain.months);
    expect(over.interest).toBeLessThan(plain.interest);
    expect(over.paid - over.interest).toBeCloseTo(200_000, 2);
  });

  it('shows payments around the chosen rate, leaving out negative rates', () => {
    expect(paymentsAtRates(200_000, { rate_pct: 5 }).map(r => r.rate)).toEqual([4, 5, 6, 7, 8]);
    expect(paymentsAtRates(200_000, { rate_pct: 0.5 }).map(r => r.rate)).toEqual([0.5, 1.5, 2.5, 3.5]);
    expect(paymentsAtRates(200_000, { rate_pct: 5 })[1].change).toBe(0);
  });
});

describe('affordability', () => {
  const people = (plan, extra = {}) => household({ plan, monthlyGross: 4000, monthlyNet: 3100, accountsTotal: 50_000, ...extra });

  it('adds up income, cash and borrowing', () => {
    const plan = { partner_gross_yearly: 30_000, partner_net_monthly: 2000, debts_monthly: 100, other_cash: 5000, keep_back: 10_000 };
    expect(people(plan)).toEqual({
      gross: 78_000, net: 5100, spare: 45_000, cash: 45_000, maxLoan: (78_000 - 1200) * 4.5, homeBudget: 2040, afterSpending: null,
    });
    expect(people({ keep_back: 90_000 })).toMatchObject({ cash: 0, spare: -40_000 });
  });

  it('finds the highest price a lender would allow, to the pound', () => {
    const plan = { home_share_pct: 100 };
    const h = people(plan); // £50,000 cash, £216,000 loan
    const { lender, heldBackBy } = affordablePrices(plan, h);
    // Costs are £4,550 with no Stamp Duty: 50,000 + 216,000 − 4,550.
    expect(lender).toBe(261_450);
    expect(heldBackBy.lender).toBe('income');
    expect(leastCash(lender, plan, h.maxLoan)).toBeLessThanOrEqual(h.cash);
    expect(leastCash(lender + 1, plan, h.maxLoan)).toBeGreaterThan(h.cash);
  });

  it('is held back by the deposit when cash is short', () => {
    const h = people({}, { accountsTotal: 14_500 });
    const { lender, heldBackBy } = affordablePrices({}, h);
    expect(lender).toBe(100_000); // 10% = 10,000, with 4,500 of costs
    expect(heldBackBy.lender).toBe('deposit');
  });

  it('stops at the monthly budget when that is lower', () => {
    const h = people({});
    const { lender, comfortable, heldBackBy } = affordablePrices({}, h);
    expect(comfortable).toBeLessThan(lender);
    expect(heldBackBy.comfortable).toBe('monthly');
    expect(homeFigures(comfortable, {}, h).monthly).toBeLessThanOrEqual(h.homeBudget);
    expect(homeFigures(comfortable + 10, {}, h).monthly).toBeGreaterThan(h.homeBudget);
  });

  it('stops where your other spending leaves nothing', () => {
    const h = people({ overpayment_monthly: 100 }, { otherSpending: 2000 }); // 3,100 − 2,000 − 100
    expect(h.afterSpending).toBe(1000); // under the 40% share of 1,240
    const { comfortable, heldBackBy } = affordablePrices({}, h);
    expect(heldBackBy.comfortable).toBe('spending');
    expect(homeFigures(comfortable, {}, h).monthly).toBeLessThanOrEqual(1000);
    expect(homeFigures(comfortable + 10, {}, h).monthly).toBeGreaterThan(1000);
    expect(affordablePrices({}, people({}, { otherSpending: 500 })).heldBackBy.comfortable).toBe('monthly');
    expect(people({}, { otherSpending: 9000 }).afterSpending).toBe(0);
  });

  it('does not jump the first-time buyer cap when the extra tax is out of reach', () => {
    const h = people({ home_share_pct: 100 }, { monthlyGross: 8000, monthlyNet: 20_000, accountsTotal: 83_000 });
    // 83,000 + 432,000 = 515,000: enough for 500,000 with £14,550 of costs, not for the full tax above it.
    expect(affordablePrices({ home_share_pct: 100 }, h).lender).toBe(500_000);
  });

  it('says nothing without the income it needs, and 0 without cash', () => {
    expect(affordablePrices({}, people({}, { monthlyGross: null }))).toMatchObject({ lender: null, comfortable: null });
    expect(affordablePrices({}, people({}, { monthlyNet: null }))).toMatchObject({ comfortable: null });
    expect(affordablePrices({}, people({}, { accountsTotal: 0 }))).toMatchObject({ lender: 0, comfortable: 0 });
  });
});

describe('homeFigures', () => {
  const h = { gross: 48_000, net: 3100, cash: 50_000, maxLoan: 216_000 };

  it('puts in all the cash left after costs', () => {
    const home = homeFigures(250_000, {}, h);
    expect(home.buying.total).toBe(4550);
    expect(home.deposit).toBe(45_450);
    expect(home.loan).toBe(204_550);
    expect(home.upfront).toBe(50_000);
    expect(home).toMatchObject({ cashShort: 0, loanOver: 0, depositShort: 0, stillToSave: 0 });
    expect(home.loanToIncome).toBeCloseTo(4.26, 2);
  });

  it('never puts in more than the price', () => {
    expect(homeFigures(20_000, {}, h)).toMatchObject({ deposit: 20_000, loan: 0, payment: 0 });
  });

  it('says how far out of reach a home is', () => {
    const home = homeFigures(300_000, {}, h);
    expect(home.loanOver).toBe(300_000 - 45_450 - 216_000);
    expect(home.stillToSave).toBe(84_000 + 4550 - 50_000);
    expect(homeFigures(250_000, { deposit: 60_000 }, h).cashShort).toBe(14_550);
    expect(homeFigures(250_000, { deposit: 5_000 }, h).depositShort).toBe(20_000);
  });

  it('follows value, debt and costs over time', () => {
    const home = homeFigures(250_000, {}, h);
    const points = ownershipOverTime(home, { growth_pct: 2 });
    expect(points).toHaveLength(31);
    expect(points[0]).toMatchObject({ worth: 250_000, owed: 204_550, yours: 45_450, costs: 4550 });
    expect(points[1].worth).toBeCloseTo(255_000);
    expect(points[30].owed).toBe(0);
    expect(points[1].costs).toBeCloseTo(4550 + points[1].interest + home.owning.total * 12);
  });
});

it('averages only months with spending', () => {
  expect(averageSpending({ '2026-01': { expenses: 1000 }, '2026-02': { expenses: 0 }, '2026-03': { expenses: 2000 } }))
    .toEqual({ average: 1500, months: 2 });
  expect(averageSpending({})).toBeNull();
});

describe('comparing and saving up', () => {
  const people = (plan, accountsTotal = 50_000) => household({ plan, monthlyGross: 4000, monthlyNet: 3100, accountsTotal });

  it('judges a home against your money', () => {
    const judge = (price, plan, other) => homeVerdict(homeFigures(price, plan, people(plan)), plan, people(plan), other);
    expect(judge(150_000, { keep_back: 5000 }, 500).status).toBe('ok');
    expect(judge(150_000, {}, 500)).toMatchObject({ status: 'near', usesAllCash: true });
    expect(judge(150_000, { keep_back: 5000 }, 2900).status).toBe('near');
    expect(judge(400_000, {}, 500).status).toBe('no');
    expect(homeVerdict(homeFigures(1, {}, household({ plan: {} })), {}, household({ plan: {} })).status).toBe('unknown');
  });

  it('saves only what belongs to the home', () => {
    const home = homeSnapshot('Flat', 200_000, { nation: 'wales', service_charge_monthly: 90, rate_pct: 3 });
    expect(home).toEqual({
      name: 'Flat', price: 200_000, nation: 'wales', furnishing: 0, council_tax_monthly: 200, utilities_monthly: 220,
      insurance_monthly: 25, service_charge_monthly: 90, maintenance_pct: 1,
    });
  });

  it('fills the emergency fund before counting later savings', () => {
    const plan = { keep_back: 9000 };
    const later = pricesLater(plan, people(plan, 3000), 500);
    expect(later.map(r => r.cash)).toEqual([0, 0, 6000, 24_000]);
    expect(later[3].lender).toBeGreaterThan(later[2].lender);
    // The home itself needs the same shortfall made up.
    const h = people(plan, 3000);
    expect(homeFigures(100_000, plan, h).stillToSave).toBe(leastCash(100_000, plan, h.maxLoan) + 6000);
  });
});

describe('selling to move', () => {
  const own = { own_value: 300_000, own_owed: 200_000 };

  it('takes off the mortgage and selling costs', () => {
    expect(saleProceeds(own)).toBe(94_000); // 300,000 − 2% − 200,000
    expect(saleProceeds({ ...own, own_owed: 0, selling_costs_pct: 1 })).toBe(297_000);
    expect(saleProceeds({ ...own, own_owed: 299_000 })).toBe(-5000);
    expect(saleProceeds({ own_value: 300_000 })).toBeNull();
  });

  it('counts only when moving home', () => {
    const cash = (buyer) => household({ plan: { buyer, sale_proceeds: 94_000 }, accountsTotal: 10_000 }).cash;
    expect([cash('mover'), cash('first_time'), cash('additional')]).toEqual([104_000, 10_000, 10_000]);
  });
});

it('rounds prices down to whole thousands', () => {
  expect([253_394, 999, 0, null].map(roundPrice)).toEqual([253_000, 0, 0, 0]);
});

describe('rentOrBuy', () => {
  const people = { gross: 0, net: 0, cash: 104_500, maxLoan: 0 };
  // Bought outright for £100,000 plus £4,440 of costs, with nothing growing.
  const flat = {
    growth_pct: 0, rent_growth_pct: 0, savings_return_pct: 0, selling_costs_pct: 0, insurance_monthly: 0, maintenance_pct: 0, rent_monthly: 500,
  };
  const buying = (plan) => homeFigures(100_000, plan, people);

  it('costs the buying fees, or the rent, when nothing grows', () => {
    const rows = rentOrBuy(buying(flat), flat, 2);
    expect(rows.map(r => [r.year, Math.round(r.buy), Math.round(r.rent)])).toEqual([[1, 4440, 6000], [2, 4440, 12_000]]);
  });

  it('counts selling costs, home value growth and what the deposit could earn', () => {
    const cost = (extra) => rentOrBuy(buying({ ...flat, ...extra }), { ...flat, ...extra }, 1)[0];
    expect(cost({ selling_costs_pct: 2 }).buy).toBeCloseTo(6440, 6);
    expect(cost({ growth_pct: 5 }).buy).toBeCloseTo(-560, 6);
    // 4% on the £104,440 up front, less the buyer's return on the £500 a month not paid in rent.
    expect(cost({ savings_return_pct: 4 }).rent).toBeCloseTo(6000 - 104_440 * 0.04, 6);
    expect(cost({ savings_return_pct: 4 }).buy).toBeLessThan(4440);
  });

  it('tries home values flat, as chosen and growing faster', () => {
    const plan = { ...flat, growth_pct: 2.1 };
    const range = rentOrBuyRange(buying(plan), plan, 1);
    expect(range.map(r => [r.growth, r.yours])).toEqual([[0, false], [2.1, true], [4.1, false]]);
    expect(range[0].gap).toBeCloseTo(6000 - 4440, 6);
    expect(range[1].gap).toBeCloseTo(6000 - 4440 + 2100, 6);
    expect(rentOrBuyRange(buying(flat), flat, 1).map(r => r.growth)).toEqual([0, 2]);
    expect(rentOrBuyRange(buying(flat), { ...flat, growth_pct: -3 }, 1).map(r => r.growth)).toEqual([-3, -1, 0]);
  });

  it('charges the interest on a mortgage', () => {
    const plan = { ...flat, rate_pct: 6, deposit: 20_000 };
    const home = homeFigures(100_000, plan, people);
    const [first] = rentOrBuy(home, plan, 1);
    const { points } = mortgageSchedule({ loan: 80_000, ratePct: 6, years: 30 });
    expect(first.buy).toBeCloseTo(4440 + points[1].interest, 4);
  });
});

it('starts from your own spending, below anything you choose', () => {
  const starts = startingValues({ average: 2996, housing: 1955.6 });
  expect(starts).toEqual({ keep_back: 9000, current_home_monthly: 1956 });
  expect(startingValues({ average: 2996, housing: 1955.6 }, 'additional').current_home_monthly).toBe(0);
  expect(startingValues(null)).toEqual({});
  expect(withDefaults({ keep_back: 0, current_home_monthly: null }, starts)).toMatchObject({ keep_back: 0, current_home_monthly: 1956 });
});

it('averages housing by category name, net of money back', () => {
  const row = (period, type, category_name, total_expenses, extra = {}) => ({ period, type, category_name, total_expenses, total_income: 0, ...extra });
  const rows = [
    row('2026-07', 'category', 'Housing', 1000), row('2026-07', 'subcategory', 'Rent', 900, { parent_name: 'Housing' }),
    row('2026-07', 'category', 'Bills', 300),
    row('2026-07', 'subcategory', 'Council Tax', 200, { parent_name: 'Bills', total_income: 50 }),
    row('2026-07', 'subcategory', 'Phone', 100, { parent_name: 'Bills' }),
    row('2026-08', 'category', 'Housing', 1000), row('2026-08', 'category', 'Parental leave', 70),
    row('2026-08', 'category', 'Home deposit, housing', 400, { bucket: '20_savings' }),
  ];
  expect(averageHousing(rows, 2)).toBe(1075); // (1,000 + 150 + 1,000) / 2
  expect(averageHousing(rows, 2, RENT)).toBe(450);
  expect(averageHousing([], 0)).toBe(0);
});

it('counts what goes into the ticked accounts, and saving with no account', () => {
  const t = (amount, linked_account_id, kind = 'investing', is_income = false) => ({ amount, linked_account_id, kind, is_income });
  const list = [t(2400, 1), t(3600, 2, 'saving'), t(5000, 3), t(1200, null, 'saving'), t(900, null), t(600, 2, 'saving', true)];
  expect(monthlySavings(list, [2])).toBe(350); // (3,600 − 600 + 1,200) / 12
  expect(monthlySavings(list, [1, 2])).toBe(550);
  expect(monthlySavings([t(100, 1, 'investing', true)], [1])).toBe(0);
});

it('writes durations in words', () => {
  expect([0, 1, 12, 27].map(durationText)).toEqual(['0 months', '1 month', '1 year', '2 years 3 months']);
});
