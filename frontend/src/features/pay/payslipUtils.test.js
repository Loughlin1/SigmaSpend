import { describe, it, expect } from 'vitest';
import {
  bankCheck, fittingChoices, formFromReading, parseMoney, payslipPayload, readingNotes, readingOptions, sumCheck, unexplained, validatePayslip,
} from './payslipUtils';

const read = (value) => ({ value, status: 'read' });
const reading = {
  fields: {
    employer: read('Made Up Widgets Ltd'), pay_date: read('2026-08-28'), period: { value: null, status: 'missing' },
    gross_pay: read(3600), income_tax: read(458.4), national_insurance: { value: null, status: 'unclear' },
    pension_employee: read(180), pension_employer: read(108), net_pay: read(2652.4),
  },
  deductions: [{ name: 'Student Loan', amount: 105.04 }],
  pension_before_gross: false,
  pension_account_id: 4,
};
const complete = () => ({ ...formFromReading(reading), national_insurance: '204.16' });

describe('parseMoney', () => {
  it('reads pounds as people type them', () => {
    expect(parseMoney('£1,234.50')).toBe(1234.5);
    expect(parseMoney('-80')).toBe(-80);
    expect(parseMoney(' ')).toBeNull();
    expect(parseMoney('12.345')).toBeNaN();
    expect(parseMoney('lots')).toBeNaN();
  });
});

describe('the review form', () => {
  it('fills in what was read, and flags what was not', () => {
    const form = formFromReading(reading);
    expect(form).toMatchObject({ gross_pay: '3600.00', national_insurance: '', pension_account_id: '4' });
    const notes = readingNotes(reading);
    expect(Object.keys(notes)).toEqual(['period', 'national_insurance']);
    expect(notes.national_insurance).toMatch(/Unclear/);
  });

  it('sends blanks as null rather than zero', () => {
    expect(payslipPayload(formFromReading(reading))).toEqual({
      employer: 'Made Up Widgets Ltd', pay_date: '2026-08-28', period: null, gross_pay: 3600, income_tax: 458.4,
      national_insurance: null, pension_employee: 180, pension_employer: 108, net_pay: 2652.4,
      taxable_pay: null, tax_code: null, ni_code: null,
      pension_before_gross: false, pension_account_id: 4, deductions: [{ name: 'Student Loan', amount: 105.04 }],
    });
  });

  it('needs the employer, date, gross and net, and real amounts', () => {
    expect(validatePayslip(complete())).toEqual({});
    const form = { ...complete(), employer: ' ', pay_date: '', gross_pay: '', income_tax: '-5', pension_employee: '-5', net_pay: 'x' };
    form.deductions = [{ key: 'a', name: '', amount: '1' }, { key: 'b', name: 'Loan', amount: '' }];
    expect(Object.keys(validatePayslip(form))).toEqual(['employer', 'pay_date', 'gross_pay', 'pension_employee', 'net_pay', 'a', 'b']);
  });
});

describe('unexplained', () => {
  it('is the gap between net pay and gross minus deductions', () => {
    expect(unexplained(complete())).toBe(0);
    expect(unexplained({ ...complete(), net_pay: '2650' })).toBe(-2.4);
    expect(unexplained({ ...complete(), gross_pay: '3420', pension_before_gross: true })).toBe(0);
  });
  it('waits for gross, net and real amounts', () => {
    expect(unexplained({ ...complete(), gross_pay: '' })).toBeNull();
    expect(unexplained({ ...complete(), income_tax: 'x' })).toBeNull();
  });
});

describe('check wording', () => {
  it('says which way it is out', () => {
    expect(sumCheck(0)).toEqual({ ok: true, text: 'Adds up' });
    expect(sumCheck(-2.4).text).toBe('Net pay is £2.40 less than gross minus deductions');
    expect(bankCheck({ status: 'matched' }).ok).toBe(true);
    expect(bankCheck({ status: 'none' }).text).toBe('No transaction found');
    expect(bankCheck({ status: 'differs', difference: 12.5 }).text).toBe('Amount differs: £12.50 more received');
  });
});

describe('choices for unclear figures', () => {
  const unclear = (...values) => ({ value: null, status: 'unclear', options: values.map(value => ({ value, label: 'X', to_date: false })) });
  const both = {
    ...reading,
    fields: { ...reading.fields, income_tax: unclear(458.4, 2292), national_insurance: unclear(204.16, 1020.8) },
  };

  it('finds the mix of amounts that makes the payslip add up', () => {
    const form = formFromReading(both);
    const options = readingOptions(both);
    expect(options.income_tax.map(o => o.text)).toEqual(['458.40', '2292.00']);
    const fits = { income_tax: '458.40', national_insurance: '204.16' };
    expect(fittingChoices(form, options)).toEqual(fits);
    expect(fittingChoices({ ...form, income_tax: '2292.00' }, options)).toEqual(fits); // still says so after a wrong pick
    expect(fittingChoices({ ...form, net_pay: '1' }, options)).toEqual({});
  });

  it('includes deductions, and doesn’t pick between mixes that both add up', () => {
    const loan = { ...reading, deductions: [{ name: 'Loan', amount: null, options: unclear(105.04, 600).options }] };
    const form = { ...formFromReading(loan), national_insurance: '204.16' };
    expect(fittingChoices(form, {})).toEqual({ [form.deductions[0].key]: '105.04' });
    const swap = { ...both, fields: { ...both.fields, income_tax: unclear(458.4, 204.16), national_insurance: unclear(204.16, 458.4) } };
    expect(fittingChoices(formFromReading(swap), readingOptions(swap))).toEqual({});
  });
});
