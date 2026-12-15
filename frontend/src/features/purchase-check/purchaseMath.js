// src/features/purchase-check/purchaseMath.js
// Pure calculations for the Purchase check page. Every function returns null
// when it doesn't have the numbers it needs, so the page can ask for them.

const positive = (v) => {
  const n = Number(v);
  return v !== '' && v !== null && v !== undefined && Number.isFinite(n) && n > 0 ? n : null;
};

/** Average working days in a month (5 days a week, 52 weeks, 12 months). */
export const WORKING_DAYS_PER_MONTH = (52 * 5) / 12;

/** How often an item gets used, as uses per year. */
export const USE_FREQUENCIES = [
  { key: 'daily', label: 'Every day', perYear: 365 },
  { key: 'few-week', label: 'A few times a week', perYear: 156 },
  { key: 'weekly', label: 'Once a week', perYear: 52 },
  { key: 'fortnightly', label: 'Every two weeks', perYear: 26 },
  { key: 'monthly', label: 'Once a month', perYear: 12 },
  { key: 'quarterly', label: 'Every three months', perYear: 4 },
  { key: 'yearly', label: 'Once a year', perYear: 1 },
];

/** Hourly pay before and after tax. Either is null if its monthly figure or the hours are missing. */
export function hourlyRates({ monthlyNet, monthlyGross, monthlyHours }) {
  const hours = positive(monthlyHours);
  const net = positive(monthlyNet);
  const gross = positive(monthlyGross);
  return {
    afterTax: hours && net ? net / hours : null,
    beforeTax: hours && gross ? gross / hours : null,
  };
}

/** Hours of work, at after-tax pay, it takes to pay for something. */
export function hoursToEarn(price, afterTaxHourly) {
  const p = positive(price);
  const rate = positive(afterTaxHourly);
  return p && rate ? p / rate : null;
}

/** Working days those hours make, given the hours you work in a month. */
export function workingDays(hours, monthlyHours) {
  const h = positive(monthlyHours);
  if (hours === null || hours === undefined || !h) return null;
  return hours / (h / WORKING_DAYS_PER_MONTH);
}

/** What you'd have to earn before tax to have `price` left after tax. */
export function preTaxEquivalent(price, { monthlyNet, monthlyGross }) {
  const p = positive(price);
  const net = positive(monthlyNet);
  const gross = positive(monthlyGross);
  return p && net && gross ? p * (gross / net) : null;
}

/** The date you reach `retirementAge`, or null without a date of birth. */
export function retirementDate(birthDate, retirementAge) {
  const age = positive(retirementAge);
  if (!birthDate || !age) return null;
  const [y, m, d] = String(birthDate).split('-').map(Number);
  if (!y || !m || !d) return null;
  return new Date(y + Math.floor(age), m - 1, d);
}

/** Years (with fraction) from `today` until retirement; 0 once it has passed. */
export function yearsUntil(date, today = new Date()) {
  if (!date) return null;
  const ms = date.getTime() - today.getTime();
  return Math.max(0, ms / (365.25 * 24 * 60 * 60 * 1000));
}

/** Value of `amount` grown at `annualReturnPct` a year, compounded yearly, for `years`. */
export function futureValue(amount, annualReturnPct, years) {
  const p = positive(amount);
  const rate = Number(annualReturnPct);
  if (!p || years === null || years === undefined || !Number.isFinite(rate)) return null;
  return p * (1 + rate / 100) ** years;
}

/** Cost each time you use it, over `years` of use at `perYear` uses a year. */
export function costPerUse(price, years, perYear) {
  const p = positive(price);
  const y = positive(years);
  const f = positive(perYear);
  if (!p || !y || !f) return null;
  const uses = y * f;
  return { uses, perUse: p / uses, perYear: p / y, perMonth: p / (y * 12) };
}

/** "45 min", "2 h 30 min", "12.5 hours", "1,240 hours". */
export function formatHours(hours) {
  if (hours === null || hours === undefined || !Number.isFinite(hours)) return '—';
  const minutes = Math.round(hours * 60);
  if (minutes < 60) return `${Math.max(minutes, 1)} min`;
  if (hours < 10) {
    const h = Math.floor(minutes / 60);
    const m = minutes % 60;
    return m ? `${h} h ${m} min` : `${h} ${h === 1 ? 'hour' : 'hours'}`;
  }
  if (hours < 100) return `${Number(hours.toFixed(1))} hours`;
  return `${Math.round(hours).toLocaleString('en-GB')} hours`;
}

/** "3 days", "1.5 days", "under a day". */
export function formatDays(days) {
  if (days === null || days === undefined || !Number.isFinite(days)) return '—';
  if (days < 1) return 'under a working day';
  const rounded = days < 10 ? Number(days.toFixed(1)) : Math.round(days);
  return `${rounded.toLocaleString('en-GB')} working ${rounded === 1 ? 'day' : 'days'}`;
}

/** "£0.42" for small amounts, "£12.50", "£1,240". */
export function formatMoney(value) {
  if (value === null || value === undefined || !Number.isFinite(value)) return '—';
  const decimals = Math.abs(value) < 1000 ? 2 : 0;
  return new Intl.NumberFormat('en-GB', {
    style: 'currency', currency: 'GBP', minimumFractionDigits: decimals, maximumFractionDigits: decimals,
  }).format(value);
}
