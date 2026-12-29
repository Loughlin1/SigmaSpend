import { describe, it, expect } from 'vitest';
import { currentMortgage, jobsPlan, monthsUntil, nextDeal, owedAfter, ownCosts, ruleOfThumb } from './ownMath';
import { monthlyPayment, mortgageSchedule } from './propertyMath';

const own = { own_value: 300_000, own_owed: 200_000, own_rate_pct: 2, own_years_left: 25 };

it('counts months between months', () => {
  expect(monthsUntil('2026-11', '2027-02')).toBe(3);
  expect(monthsUntil('2026-11', '2026-09')).toBe(-2);
});

describe('your mortgage', () => {
  it('needs what you owe, the rate and the time left', () => {
    expect(currentMortgage({ own_owed: 200_000, own_rate_pct: 2 })).toBeNull();
    expect(currentMortgage({ ...own, own_owed: 0 })).toBeNull();
    expect(currentMortgage({ ...own, own_rate_pct: 0 }).payment).toBeCloseTo(200_000 / 300, 6);
  });

  it('works out the payment, interest left and part years', () => {
    const m = currentMortgage({ ...own, own_years_left: 22.5 });
    expect(m.monthsLeft).toBe(270);
    expect(m.payment).toBeCloseTo(monthlyPayment(200_000, 2, 22.5), 6);
    expect(m.interestLeft).toBeCloseTo(m.payment * 270 - 200_000, 2);
  });

  it('owes the same after some months as the year-by-year schedule', () => {
    const terms = { loan: 200_000, ratePct: 2, years: 25, overpayment: 100 };
    expect(owedAfter(terms, 24)).toBeCloseTo(mortgageSchedule(terms).points[2].owed, 6);
    expect(owedAfter(terms, 400)).toBe(0);
  });
});

describe('the next deal', () => {
  it('uses what is owed and the time left when the deal ends', () => {
    const plan = { ...own, own_deal_ends: '2028-09', own_new_rate_pct: 5 };
    const m = currentMortgage(plan);
    const deal = nextDeal(plan, m, '2026-09');
    expect(deal.months).toBe(24);
    expect(deal.payment).toBeCloseTo(monthlyPayment(owedAfter(m.terms, 24), 5, 23), 6);
    expect(deal.change).toBeCloseTo(deal.payment - m.payment, 6);
    expect(deal.rates.map(r => r.rate)).toEqual([4, 5, 6, 7, 8]);
    expect(deal.loanToValue).toBeCloseTo((deal.owed / 300_000) * 100, 6);
  });

  it('is as if it ended now with no date or a past one', () => {
    const m = currentMortgage(own);
    expect(nextDeal(own, m, '2026-09')).toMatchObject({ away: null, months: 0, owed: 200_000 });
    expect(nextDeal({ ...own, own_deal_ends: '2026-06' }, m, '2026-09')).toMatchObject({ away: -3, months: 0, owed: 200_000 });
  });

  it('costs nothing once the mortgage is paid off first', () => {
    const plan = { ...own, own_years_left: 1, own_deal_ends: '2028-09' };
    expect(nextDeal(plan, currentMortgage(plan), '2026-09')).toMatchObject({ owed: 0, payment: 0 });
  });
});

describe('big jobs', () => {
  const job = (name, cost, due) => ({ name, cost, due });

  it('finds the steady amount that is ready for each job in turn', () => {
    // Boiler: 3,000 in 10 months = 300. Both: 9,000 in 60 months = 150.
    const plan = jobsPlan([job('Roof', 6000, '2031-09'), job('Boiler', 3000, '2027-07')], 0, '2026-09');
    expect(plan.jobs.map(j => j.name)).toEqual(['Boiler', 'Roof']);
    expect(plan).toMatchObject({ monthly: 300, drives: 'Boiler', total: 9000, shortNow: 0 });
    // A later job can set the pace: 33,000 in 60 months = 550.
    expect(jobsPlan([job('Roof', 30_000, '2031-09'), job('Boiler', 3000, '2027-07')], 0, '2026-09')).toMatchObject({ monthly: 550, drives: 'Roof' });
  });

  it('uses savings on jobs due now first', () => {
    const jobs = [job('Leak', 2000, '2026-09'), job('Boiler', 3000, '2027-07')];
    expect(jobsPlan(jobs, 500, '2026-09')).toMatchObject({ shortNow: 1500, monthly: 300 });
    expect(jobsPlan(jobs, 4000, '2026-09')).toMatchObject({ shortNow: 0, monthly: 100 });
    expect(jobsPlan(jobs, 9000, '2026-09')).toMatchObject({ shortNow: 0, monthly: 0, drives: null });
    expect(jobsPlan(undefined, 0, '2026-09')).toMatchObject({ jobs: [], monthly: 0 });
  });
});

it('adds up the monthly cost', () => {
  expect(ownCosts({ own_overpayment_monthly: 100 }, 800, 60)).toBe(800 + 100 + 200 + 220 + 25 + 0 + 50 + 60);
  expect(ownCosts({ own_overpayment_monthly: 100 }, 0, 0)).toBe(495); // nothing to overpay
  expect(ruleOfThumb(300_000)).toBe(250);
});
