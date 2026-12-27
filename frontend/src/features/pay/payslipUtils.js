// src/features/pay/payslipUtils.js
// Helpers for payslips: turning what was read into a form, checking it, and describing the checks.
import { formatGBP } from '../dashboard/utils/dashboard';

/** The money figures on a payslip, in the order they're shown. `signed` ones can be a refund. */
export const MONEY_FIELDS = [
  { key: 'gross_pay', label: 'Gross pay', required: true },
  { key: 'taxable_pay', label: 'Taxable pay' },
  { key: 'income_tax', label: 'Income tax', signed: true },
  { key: 'national_insurance', label: 'National Insurance', signed: true },
  { key: 'pension_employee', label: 'Your pension' },
  { key: 'pension_employer', label: 'Employer’s pension' },
  { key: 'net_pay', label: 'Net pay', required: true },
];

/** What each term in the Payslips section means, shown as tooltips. */
export const MEANINGS = {
  gross_pay: 'Your pay before anything is taken off. Some payslips show it with a salary sacrifice pension already taken off.',
  taxable_pay: 'The part of your pay that income tax is worked out on: usually gross pay less your pension contribution.',
  income_tax: 'Tax on your earnings. Your employer takes it from your pay and sends it to HMRC. Often printed as “PAYE tax”.',
  national_insurance: 'Your National Insurance contributions (NIC). They count towards your State Pension and some benefits. What your employer pays isn’t included.',
  pension: 'Everything paid into your workplace pension: your part and your employer’s together.',
  pension_employee: 'What you pay into your workplace pension. It comes out of your pay, so it lowers your net pay.',
  pension_employer: 'What your employer adds to your pension on top of your pay. It doesn’t change your net pay.',
  other_deductions: 'Anything else taken off your pay, such as a student loan, union fees or a cycle to work scheme.',
  net_pay: 'Your take-home pay: what’s left after deductions, and what should reach your bank.',
  tax_year: 'The UK tax year runs from 6 April to 5 April. A payslip counts in the year its pay date falls in.',
  pay_date: 'The day you were paid. It decides which tax year the payslip counts in.',
  checks: 'Adds up: gross pay minus deductions equals net pay.\nMatched: the same amount as your net pay reached your bank.',
};

export const pounds = (v, options) => formatGBP(v, { decimals: 2, ...options });

/** Pounds typed by hand ("£1,234.50", "-80") as a number; null when blank, NaN when it isn't one. */
export function parseMoney(text) {
  const t = String(text ?? '').replace(/[£,\s]/g, '').replace('−', '-');
  if (t === '') return null;
  return /^-?(\d+(\.\d{0,2})?|\.\d{1,2})$/.test(t) ? Number(t) : NaN;
}

const toText = (v) => (v === null || v === undefined ? '' : typeof v === 'number' ? v.toFixed(2) : String(v));
// A value the reader found for an unclear figure, as it would be typed in the form.
const toOptions = (options) => (options ?? []).map(o => ({ text: toText(o.value), label: o.label, toDate: o.to_date }));
const FIELD_KEYS = ['employer', 'pay_date', 'period', ...MONEY_FIELDS.map(f => f.key), 'tax_code', 'ni_code'];

let nextKey = 0;
export const newDeduction = (d = {}) => ({
  key: `d${nextKey++}`, name: d.name ?? '', amount: toText(d.amount), options: toOptions(d.options),
});

const formFrom = (values, source) => ({
  ...Object.fromEntries(FIELD_KEYS.map(k => [k, toText(values[k])])),
  pension_before_gross: Boolean(source.pension_before_gross),
  pension_account_id: String(source.pension_account_id ?? ''),
  deductions: (source.deductions ?? []).map(newDeduction),
});

/** The review form for a PDF that was read. */
export const formFromReading = (reading) =>
  formFrom(Object.fromEntries(FIELD_KEYS.map(k => [k, reading.fields?.[k]?.value])), reading);

/** The edit form for a saved payslip. */
export const formFromPayslip = (payslip) => formFrom(payslip, payslip);

/** Why a figure was left empty after reading the PDF, by field. */
export function readingNotes(reading) {
  const notes = {};
  FIELD_KEYS.forEach(k => {
    const status = reading?.fields?.[k]?.status;
    const required = ['employer', 'pay_date'].includes(k) || MONEY_FIELDS.some(f => f.key === k && f.required);
    if (status === 'missing') notes[k] = required ? 'Not found. Enter it from the payslip.' : 'Not found. Leave it empty if it isn’t on the payslip.';
    if (status === 'unclear') {
      notes[k] = reading.fields[k].options?.length
        ? 'Unclear which is right. Choose one below, or type it in.'
        : 'Unclear which is right. Enter it from the payslip.';
    }
  });
  return notes;
}

/** How far net pay is from gross minus deductions, in pounds: 0 when it adds up, null until
 *  gross and net are filled in or while an amount isn't a number. */
export function unexplained(form) {
  const v = Object.fromEntries(MONEY_FIELDS.map(f => [f.key, parseMoney(form[f.key])]));
  const others = form.deductions.map(d => parseMoney(d.amount));
  if (v.gross_pay === null || v.net_pay === null) return null;
  if ([...Object.values(v), ...others].some(Number.isNaN)) return null;
  const pence = (n) => Math.round((n ?? 0) * 100);
  const expected = pence(v.gross_pay) - pence(v.income_tax) - pence(v.national_insurance)
    - (form.pension_before_gross ? 0 : pence(v.pension_employee))
    - others.reduce((s, n) => s + pence(n), 0);
  return (pence(v.net_pay) - expected) / 100;
}

/** The values each unclear figure could be, by field. */
export const readingOptions = (reading) =>
  Object.fromEntries(FIELD_KEYS.map(k => [k, toOptions(reading?.fields?.[k]?.options)]).filter(([, o]) => o.length));

/** Which choices make the payslip add up, by field (deductions by their key). Tries every mix of
 *  the amounts found, keeping any the user typed; a field is left out when more than one would do. */
export function fittingChoices(form, options) {
  const open = [
    ...MONEY_FIELDS.filter(f => options[f.key] && f.key !== 'taxable_pay').map(f => ({ key: f.key, now: form[f.key], options: options[f.key] })),
    ...form.deductions.filter(d => d.options.length).map(d => ({ key: d.key, now: d.amount, options: d.options })),
  ].filter(f => f.now.trim() === '' || f.options.some(o => o.text === f.now));
  if (!open.length || open.reduce((n, f) => n * f.options.length, 1) > 1000) return {};

  let mixes = [{}];
  open.forEach(f => { mixes = mixes.flatMap(m => f.options.map(o => ({ ...m, [f.key]: o.text }))); });
  const fitting = mixes.filter(m => unexplained({
    ...form, ...m, deductions: form.deductions.map(d => ({ ...d, amount: m[d.key] ?? d.amount })),
  }) === 0);
  return Object.fromEntries(open
    .filter(f => fitting.length && fitting.every(m => m[f.key] === fitting[0][f.key]))
    .map(f => [f.key, fitting[0][f.key]]));
}

/** Problems that stop a payslip being saved, by field (deductions by their key). */
export function validatePayslip(form) {
  const errors = {};
  if (!form.employer.trim()) errors.employer = 'Enter the employer.';
  if (!/^\d{4}-\d{2}-\d{2}$/.test(form.pay_date)) errors.pay_date = 'Enter the pay date.';
  MONEY_FIELDS.forEach(({ key, label, required, signed }) => {
    const v = parseMoney(form[key]);
    if (v === null) { if (required) errors[key] = `Enter the ${label.toLowerCase()}.`; }
    else if (Number.isNaN(v)) errors[key] = 'Enter an amount, e.g. 450.20.';
    else if (v < 0 && !signed) errors[key] = 'This can’t be less than zero.';
  });
  form.deductions.forEach(d => {
    const v = parseMoney(d.amount);
    if (!d.name.trim()) errors[d.key] = 'Name this deduction, or remove it.';
    else if (v === null || Number.isNaN(v)) errors[d.key] = 'Enter an amount, e.g. 105.00, or remove it.';
  });
  return errors;
}

/** What to send to save the form. */
export function payslipPayload(form) {
  return {
    employer: form.employer.trim(),
    pay_date: form.pay_date,
    period: form.period.trim() || null,
    ...Object.fromEntries(MONEY_FIELDS.map(f => [f.key, parseMoney(form[f.key])])),
    tax_code: form.tax_code.trim() || null,
    ni_code: form.ni_code.trim() || null,
    pension_before_gross: form.pension_before_gross,
    pension_account_id: form.pension_account_id ? Number(form.pension_account_id) : null,
    deductions: form.deductions.map(d => ({ name: d.name.trim(), amount: parseMoney(d.amount) })),
  };
}

/** "Adds up", or how far out: { ok, text }. */
export function sumCheck(off) {
  if (off === 0) return { ok: true, text: 'Adds up' };
  return { ok: false, text: `Net pay is ${pounds(Math.abs(off))} ${off > 0 ? 'more' : 'less'} than gross minus deductions` };
}

/** What the bank shows for a payslip: { ok, text }. */
export function bankCheck(bank) {
  if (bank.status === 'matched') return { ok: true, text: 'Matched' };
  if (bank.status === 'none') return { ok: false, text: 'No transaction found' };
  return { ok: false, text: `Amount differs: ${pounds(Math.abs(bank.difference))} ${bank.difference > 0 ? 'more' : 'less'} received` };
}

/** The server's reason for refusing something, or a fallback. */
export function errorText(err, fallback) {
  const detail = err?.response?.data?.detail;
  return typeof detail === 'string' ? detail : fallback;
}
