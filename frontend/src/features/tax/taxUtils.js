// src/features/tax/taxUtils.js
// Helpers for the Tax page: labels, meanings, and the form for figures typed in by hand.
import { parseMoney, pounds } from '../pay/payslipUtils';

/** The kinds of income typed in, in the order they're offered. */
export const INCOME_KINDS = [
  { key: 'dividends', label: 'Dividends', example: 'e.g. the company or platform' },
  { key: 'self_employment', label: 'Self-employed or side income', example: 'e.g. freelance work' },
  { key: 'rental', label: 'Rental income', example: 'e.g. the property' },
  { key: 'other', label: 'Other taxable income', example: 'e.g. State Pension' },
];
export const kindLabel = (kind) => INCOME_KINDS.find(k => k.key === kind)?.label;

const EXPENSE_KINDS = ['self_employment', 'rental'];
const TAX_FREE_KINDS = ['interest', 'dividends', 'capital_gains'];
export const hasExpenses = (kind) => EXPENSE_KINDS.includes(kind);
export const canBeTaxFree = (kind) => TAX_FREE_KINDS.includes(kind);

/** Capital Gains Tax rates went up partway through this tax year (2024/25). */
export const RATE_CHANGE_YEAR = 2024;

/** What each term on the page means, shown as tooltips. */
export const MEANINGS = {
  gross_pay: 'Your pay before anything is taken off.',
  taxable_pay: 'The part of your pay that income tax is worked out on: usually gross pay less your pension contribution.',
  income_tax: 'Income tax your employer already took from your pay and sent to HMRC (Pay As You Earn).',
  national_insurance: 'National Insurance taken from your pay. It’s settled through your pay, so it isn’t part of the estimate.',
  pension_employee: 'What you paid into your workplace pension. Your employer’s part isn’t included.',
  net_pay: 'Your take-home pay.',
  tax_code: 'Tells your employer how much of your pay is tax-free. 1257L means £12,570 a year.',
  ni_code: 'Your National Insurance category letter. Most employees are A.',
  tax_free: 'Interest from an ISA isn’t taxed and doesn’t go on your tax return.',
  capital_gains: 'Profit from selling investments: what you sold them for, less what they cost and any fees. A loss lowers your other gains.',
  personal_allowance: 'Income you pay no tax on. It shrinks by £1 for every £2 you earn over £100,000.',
  tax_paid: 'The income tax on this year’s payslips.',
};

/** What each slice of the estimate is. A 0% slice is covered by an allowance. */
export function lineLabel({ kind, rate }) {
  if (kind === 'interest') return rate === 0 ? 'Interest covered by savings allowances' : 'Interest';
  if (kind === 'dividends') return rate === 0 ? 'Dividends covered by the dividend allowance' : 'Dividends';
  return kind === 'gains' ? 'Capital gains' : 'Pay and other income';
}

/** The pay table's money columns. */
export const PAY_COLUMNS = [
  { key: 'gross_pay', label: 'Gross pay' },
  { key: 'taxable_pay', label: 'Taxable pay' },
  { key: 'income_tax', label: 'PAYE tax' },
  { key: 'national_insurance', label: 'NI' },
  { key: 'pension_employee', label: 'Pension contribution' },
  { key: 'net_pay', label: 'Net pay' },
];

/** What's worth knowing about a typed-in income or gain, e.g. "Rental income, £200.00 expenses". */
export const incomeDetail = (e) => [
  kindLabel(e.kind),
  hasExpenses(e.kind) && e.expenses > 0 && `${pounds(e.expenses)} expenses`,
  e.tax_free && 'tax-free',
].filter(Boolean).join(', ');
export const gainDetail = (g) => [
  g.before_rate_change && 'Sold before 30 October 2024', g.tax_free && 'Tax-free',
].filter(Boolean).join(', ');

/** Taxable pay, all interest and everything typed in as income, before expenses. */
export function incomeTotal({ entries, pay_totals: pay, interest_total: interest }) {
  return entries.reduce((sum, e) => sum + Math.round(e.amount * 100), Math.round(pay.taxable_pay * 100) + Math.round(interest * 100)) / 100;
}

export const owedLabel = (owed) => (owed < 0 ? 'Due back to you' : 'You owe');

/** Why the estimate may be off: [{ text, fix }], where fix is what to do about it in the app. */
export function estimateWarnings({ is_over: isOver, months_without_payslip: missing, pay }) {
  const notes = [];
  if (!isOver) {
    notes.push({ text: 'This tax year isn’t over. A full year’s allowances are set against your income so far, so this can look like a refund until the year ends.' });
  }
  if (!pay.length) notes.push({ text: 'There are no payslips in this tax year, so any pay and the tax taken from it aren’t counted.' });
  else if (missing.length) {
    notes.push({ text: `No payslips with a pay date from ${monthRanges(missing)}.`, fix: 'If you were paid then, add them on the Pay page.' });
  }
  return notes;
}

export const ESTIMATE_LIMITS = 'This is an estimate, not tax advice. It leaves out National Insurance on self-employed profits, '
  + 'student loan repayments, the High Income Child Benefit Charge, Marriage Allowance, Gift Aid, tax relief on personal pensions, '
  + 'losses from earlier years, and tax you’ve already paid outside PAYE. Gains are taxed at the rates for shares, not property.';

const toText = (v) => (v === null || v === undefined ? '' : Number(v).toFixed(2));

export const newForm = (kind, entry) => ({
  kind: entry?.kind ?? kind,
  name: entry?.name ?? '',
  account_id: String(entry?.account_id ?? ''),
  amount: toText(entry?.amount),
  expenses: toText(entry?.expenses),
  tax_free: Boolean(entry?.tax_free),
  before_rate_change: Boolean(entry?.before_rate_change),
});

/** Problems that stop an entry being saved, by field. */
export function validateEntry(form) {
  const errors = {};
  const gain = form.kind === 'capital_gains';
  if (gain && !form.account_id) errors.account_id = 'Choose the investment account.';
  if (!gain && !form.name.trim()) errors.name = 'Say where this came from.';
  const amount = parseMoney(form.amount);
  if (amount === null) errors.amount = 'Enter the amount.';
  else if (Number.isNaN(amount)) errors.amount = 'Enter an amount, e.g. 450.20.';
  else if (amount < 0 && !gain) errors.amount = 'This can’t be less than zero.';
  if (hasExpenses(form.kind)) {
    const expenses = parseMoney(form.expenses);
    if (Number.isNaN(expenses)) errors.expenses = 'Enter an amount, e.g. 450.20.';
    else if (expenses < 0) errors.expenses = 'This can’t be less than zero.';
  }
  return errors;
}

/** What to send to save the form. Leaves out whatever its kind doesn't have. */
export function entryPayload(form) {
  const gain = form.kind === 'capital_gains';
  return {
    kind: form.kind,
    name: gain ? null : form.name.trim(),
    account_id: gain ? Number(form.account_id) : null,
    amount: parseMoney(form.amount),
    expenses: hasExpenses(form.kind) ? parseMoney(form.expenses) : null,
    tax_free: canBeTaxFree(form.kind) && form.tax_free,
    before_rate_change: gain && form.before_rate_change,
  };
}

const shortDay = (d) => d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });

/** Tax months (each given by its first day, the 6th) as date ranges, joining any that follow on:
 *  "6 Jun 2025 to 5 Aug 2025 and 6 Nov 2025 to 5 Dec 2025". */
export function monthRanges(days) {
  const ranges = [];
  days.forEach(day => {
    const start = new Date(`${day}T00:00`);
    const next = new Date(start.getFullYear(), start.getMonth() + 1, 6);
    const last = ranges.at(-1);
    if (last && last.next.getTime() === start.getTime()) last.next = next;
    else ranges.push({ start, next });
  });
  const texts = ranges.map(r => `${shortDay(r.start)} to ${shortDay(new Date(r.next.getFullYear(), r.next.getMonth(), 5))}`);
  return texts.length < 2 ? texts.join('') : `${texts.slice(0, -1).join(', ')} and ${texts.at(-1)}`;
}
