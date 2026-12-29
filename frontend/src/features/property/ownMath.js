// src/features/property/ownMath.js
// Pure calculations for a home you already own: its mortgage, the next deal, and big jobs.
import { DEFAULTS, monthlyPayment, mortgageSchedule, withDefaults } from './propertyMath';

const index = (month) => { const [y, m] = month.split('-').map(Number); return y * 12 + m; };

/** Months from one YYYY-MM to another; negative when it's in the past. */
export const monthsUntil = (from, to) => index(to) - index(from);

/** What's still owed after some months of paying. */
export function owedAfter({ loan, ratePct, years, overpayment = 0 }, months) {
  const r = ratePct / 100 / 12;
  const pay = monthlyPayment(loan, ratePct, years) + overpayment;
  let owed = loan;
  for (let m = 0; m < months && owed > 0; m += 1) owed = Math.max(0, owed * (1 + r) - pay);
  return owed < 0.005 ? 0 : owed;
}

/** Your mortgage today, or null until what's owed, the rate and the years left are known. */
export function currentMortgage(plan) {
  const p = withDefaults(plan);
  if (!(p.own_owed > 0) || p.own_rate_pct === undefined || !(p.own_years_left > 0)) return null;
  const terms = { loan: p.own_owed, ratePct: p.own_rate_pct, years: Math.round(p.own_years_left * 12) / 12 };
  const plain = mortgageSchedule(terms);
  const actual = mortgageSchedule({ ...terms, overpayment: p.own_overpayment_monthly });
  return {
    terms: { ...terms, overpayment: p.own_overpayment_monthly },
    payment: monthlyPayment(terms.loan, terms.ratePct, terms.years),
    monthsLeft: actual.months,
    interestLeft: actual.interest,
    interestSaved: plain.interest - actual.interest,
    monthsSaved: plain.months - actual.months,
  };
}

/**
 * When the deal ends: what you'd owe then and the payment at the new rate and rates around it,
 * against today's payment. With no date, or one that has passed, it's as if it ended now.
 */
export function nextDeal(plan, mortgage, thisMonth) {
  const p = withDefaults(plan);
  const { terms, payment } = mortgage;
  const away = p.own_deal_ends ? monthsUntil(thisMonth, p.own_deal_ends) : null;
  const months = Math.max(0, away ?? 0);
  const owed = owedAfter(terms, months);
  const yearsLeft = Math.max(0, terms.years - months / 12);
  const at = (rate) => monthlyPayment(owed, rate, yearsLeft);
  return {
    away, months, owed,
    payment: at(p.own_new_rate_pct),
    change: at(p.own_new_rate_pct) - payment,
    loanToValue: p.own_value > 0 ? (owed / p.own_value) * 100 : null,
    rates: [-1, 0, 1, 2, 3]
      .map(step => ({ step, rate: Math.round((p.own_new_rate_pct + step) * 100) / 100 }))
      .filter(({ rate }) => rate >= 0)
      .map(r => ({ ...r, payment: at(r.rate), change: at(r.rate) - payment })),
  };
}

/**
 * Saving for big jobs: the smallest steady amount a month that has the money ready for each one
 * in turn, after what's already put by. Jobs due this month or earlier are needed now.
 * `drives` is the job that sets the amount.
 */
export function jobsPlan(jobs = [], saved = 0, thisMonth) {
  const list = [...jobs].sort((a, b) => a.due.localeCompare(b.due))
    .map(job => ({ ...job, months: monthsUntil(thisMonth, job.due) }));
  const dueNow = list.filter(j => j.months <= 0).reduce((sum, j) => sum + j.cost, 0);
  const spare = Math.max(0, saved - dueNow);
  let needed = 0;
  let monthly = 0;
  let drives = null;
  list.filter(j => j.months > 0).forEach(job => {
    needed += job.cost;
    const rate = (needed - spare) / job.months;
    if (rate > monthly) { monthly = rate; drives = job.name; }
  });
  return {
    jobs: list, monthly, drives,
    total: list.reduce((sum, j) => sum + j.cost, 0),
    shortNow: Math.max(0, dueNow - saved),
  };
}

/** What the home you own costs a month, with what to set aside for big jobs. */
export function ownCosts(plan, payment, setAside) {
  const p = withDefaults(plan);
  return payment + p.own_overpayment_monthly * (payment > 0 ? 1 : 0) + p.own_council_tax_monthly + p.own_utilities_monthly
    + p.own_insurance_monthly + p.own_service_charge_monthly + p.own_repairs_monthly + setAside;
}

/** The usual rule of thumb for upkeep, a month: 1% of the home's value a year. */
export const ruleOfThumb = (value) => (value * DEFAULTS.maintenance_pct) / 100 / 12;
