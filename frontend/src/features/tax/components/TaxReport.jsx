// A tax year laid out for paper: the estimate, the tables behind it and how it was worked out.
import PrintReport, { ReportFigures, ReportTable } from '../../../components/export/PrintReport';
import { dayLabel } from '../../investments/investmentMath';
import { pounds } from '../../pay/payslipUtils';
import {
  ESTIMATE_LIMITS, PAY_COLUMNS, estimateWarnings, gainDetail, incomeDetail, incomeTotal, lineLabel, owedLabel,
} from '../taxUtils';

const withDetail = (name, detail) => <>{name}{detail && <span className="print-report__detail">{detail}</span>}</>;
const money = (label) => ({ label, num: true });
const Note = ({ children }) => <p className="print-report__note">{children}</p>;

export default function TaxReport({ data, fileName, onDone }) {
  const { estimate, pay, pay_totals: totals, interest, interest_total: interestTotal, interest_taxable: taxable, entries, gains } = data;
  return (
    <PrintReport
      fileName={fileName}
      title={`Tax year ${data.tax_year}`}
      subtitle={`6 April ${data.start_year} to 5 April ${data.start_year + 1}`}
      onDone={onDone}
    >
      {estimate ? (
        <>
          <ReportFigures items={[
            [`${owedLabel(estimate.owed)}${data.is_over ? '' : ' so far'}`, pounds(Math.abs(estimate.owed))],
            ['Income tax', pounds(estimate.income_tax)],
            ['Capital Gains Tax', pounds(estimate.gains_tax)],
            ['Already paid (PAYE)', pounds(estimate.tax_paid)],
          ]} />
          <Note>
            An estimate, not tax advice, at the rates for England, Wales and Northern Ireland. The end of this report
            says what it leaves out. The return and payment are due by {dayLabel(data.file_by)}.
          </Note>
        </>
      ) : <Note>There’s no estimate for this year because its tax rates aren’t in the app.</Note>}
      {estimateWarnings(data).map(({ text }) => <Note key={text}><strong>Check:</strong> {text}</Note>)}

      <ReportTable
        title="Income"
        columns={[{ label: 'Income' }, money('Amount')]}
        rows={[
          { key: 'pay', cells: [withDetail('Pay', 'Taxable pay'), pounds(totals.taxable_pay)] },
          { key: 'interest', cells: ['Interest', pounds(interestTotal)] },
          ...entries.map(e => ({ key: e.id, cells: [withDetail(e.name, incomeDetail(e)), pounds(e.amount)] })),
          { key: 'total', kind: 'total', cells: ['Total', pounds(incomeTotal(data))] },
        ]}
      />

      {pay.length > 0 && (
        <ReportTable
          title="Pay"
          compact
          columns={[{ label: 'Pay date' }, ...PAY_COLUMNS.map(c => money(c.label)), { label: 'Tax code' }, { label: 'NI code' }]}
          rows={[
            ...pay.map(p => ({
              key: p.payslip_id,
              cells: [
                withDetail(dayLabel(p.pay_date), p.employer),
                ...PAY_COLUMNS.map(c => (p[c.key] === null || p[c.key] === undefined ? '—'
                  : `${pounds(p[c.key])}${c.key === 'taxable_pay' && p.taxable_worked_out ? '*' : ''}`)),
                p.tax_code ?? '—',
                p.ni_code ?? '—',
              ],
            })),
            { key: 'total', kind: 'total', cells: ['Total', ...PAY_COLUMNS.map(c => pounds(totals[c.key])), '', ''] },
          ]}
        >
          {pay.some(p => p.taxable_worked_out) && (
            <Note>* The payslip has no taxable pay saved, so this is gross pay less the pension contribution.</Note>
          )}
        </ReportTable>
      )}

      {interest.length > 0 && (
        <ReportTable
          title="Interest"
          columns={[{ label: 'Account' }, { label: 'Tax-free' }, money('Interest')]}
          rows={[
            ...interest.map(r => ({
              key: r.entry_id ? `e${r.entry_id}` : `b${r.bank_account_id}`, cells: [r.name, r.tax_free ? 'Yes' : 'No', pounds(r.amount)],
            })),
            { key: 'total', kind: 'total', cells: [withDetail('Total', taxable !== interestTotal && `${pounds(taxable)} taxable`), '', pounds(interestTotal)] },
          ]}
        />
      )}

      {gains.length > 0 && (
        <ReportTable
          title="Capital gains"
          columns={[{ label: 'Account' }, money('Capital gain')]}
          rows={[
            ...gains.map(g => ({ key: g.id, cells: [withDetail(g.name, gainDetail(g)), pounds(g.amount)] })),
            { key: 'total', kind: 'total', cells: ['Total', pounds(data.gains_total)] },
          ]}
        />
      )}

      {estimate && (
        <ReportTable
          title="How the estimate is worked out"
          columns={[{ label: 'Part' }, money('Amount'), money('Rate'), money('Tax')]}
          rows={[
            { key: 'allowance', cells: ['Personal allowance', pounds(estimate.personal_allowance), '0%', pounds(0)] },
            ...estimate.lines.map((l, i) => ({ key: i, cells: [lineLabel(l), pounds(l.amount), `${l.rate}%`, pounds(l.tax)] })),
            { key: 'paid', cells: ['Already paid through PAYE', '', '', pounds(-estimate.tax_paid)] },
            { key: 'owed', kind: 'total', cells: [owedLabel(estimate.owed), '', '', pounds(Math.abs(estimate.owed))] },
          ]}
        >
          <Note>{ESTIMATE_LIMITS}</Note>
        </ReportTable>
      )}
    </PrintReport>
  );
}
