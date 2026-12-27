// A tax year's tables as CSV files, for the Tax page's export.
import { PAY_COLUMNS, gainDetail, incomeTotal, kindLabel, lineLabel, owedLabel } from './taxUtils';

const ukDate = (iso) => iso.split('-').reverse().join('/');
const yesNo = (v) => (v ? 'Yes' : 'No');

/**
 * The tables that have something in them: [{ key, label, headers, rows }]. Each ends with its
 * total, as on the page.
 */
export function taxCsvTables(data) {
  const { pay, pay_totals: totals, interest, interest_total: interestTotal, entries, gains, gains_total: gainsTotal, estimate } = data;
  const tables = [
    pay.length > 0 && {
      key: 'pay',
      label: 'Pay',
      headers: ['Pay date', 'Employer', ...PAY_COLUMNS.map(c => c.label), 'Taxable pay worked out', 'Tax code', 'NI code'],
      rows: [
        ...pay.map(p => [ukDate(p.pay_date), p.employer, ...PAY_COLUMNS.map(c => p[c.key]), yesNo(p.taxable_worked_out), p.tax_code, p.ni_code]),
        ['Total', null, ...PAY_COLUMNS.map(c => totals[c.key]), null, null, null],
      ],
    },
    interest.length > 0 && {
      key: 'interest',
      label: 'Interest',
      headers: ['Account', 'Interest', 'Tax-free'],
      rows: [...interest.map(r => [r.name, r.amount, yesNo(r.tax_free)]), ['Total', interestTotal, null]],
    },
    (pay.length > 0 || interest.length > 0 || entries.length > 0) && {
      key: 'income',
      label: 'Income',
      headers: ['Income', 'Type', 'Amount', 'Expenses', 'Tax-free'],
      rows: [
        ['Pay', 'Taxable pay', totals.taxable_pay, null, null],
        ['Interest', null, interestTotal, null, null],
        ...entries.map(e => [e.name, kindLabel(e.kind), e.amount, e.expenses, yesNo(e.tax_free)]),
        ['Total', null, incomeTotal(data), null, null],
      ],
    },
    gains.length > 0 && {
      key: 'capital-gains',
      label: 'Capital gains',
      headers: ['Account', 'Capital gain', 'Details'],
      rows: [...gains.map(g => [g.name, g.amount, gainDetail(g) || null]), ['Total', gainsTotal, null]],
    },
    estimate && {
      key: 'estimate',
      label: 'How the estimate is worked out',
      headers: ['Part', 'Amount', 'Rate (%)', 'Tax'],
      rows: [
        ['Personal allowance', estimate.personal_allowance, 0, 0],
        ...estimate.lines.map(l => [lineLabel(l), l.amount, l.rate, l.tax]),
        ['Already paid through PAYE', null, null, -estimate.tax_paid],
        [`${owedLabel(estimate.owed)} (estimate)`, null, null, Math.abs(estimate.owed)],
      ],
    },
  ];
  return tables.filter(Boolean);
}

/** "sigmaspend-tax-2025-26-pay". */
export const taxFileName = (data, table) => ['sigmaspend-tax', data.tax_year.replace('/', '-'), table].filter(Boolean).join('-');
