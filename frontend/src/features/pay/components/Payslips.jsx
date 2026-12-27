// The "Payslips" card: what you've paid in tax, National Insurance, pension and other
// deductions for a UK tax year or all time, and each payslip with its two checks: whether
// it adds up, and whether the money arrived in the bank.
import { useState } from 'react';
import ConfirmationModal from '../../../components/ui/ConfirmationModal';
import Term from '../../../components/ui/Term';
import { dayLabel } from '../../investments/investmentMath';
import usePayslips from '../hooks/usePayslips';
import { MEANINGS, bankCheck, pounds, sumCheck } from '../payslipUtils';
import PayslipDialog from './PayslipDialog';
import PayslipMatchDialog from './PayslipMatchDialog';
import '../../../styles/lists.css';

const COLUMNS = [
  { key: 'gross_pay', label: 'Gross' },
  { key: 'income_tax', label: 'Income tax' },
  { key: 'national_insurance', label: 'National Insurance' },
  { key: 'pension_employee', label: 'Your pension' },
  { key: 'pension_employer', label: 'Employer pension' },
  { key: 'other_deductions', label: 'Other' },
  { key: 'net_pay', label: 'Net' },
];

const ALL = 'all';
const count = (n) => `${n} payslip${n === 1 ? '' : 's'}`;

function Check({ ok, text }) {
  return (
    <span className={`payslip-check payslip-check--${ok ? 'ok' : 'warn'}`}>
      <span aria-hidden="true">{ok ? '✓' : '!'}</span> {text}
    </span>
  );
}

function Totals({ totals }) {
  const pension = totals.pension_employee + totals.pension_employer;
  const tiles = [
    ['income_tax', 'Income tax', totals.income_tax],
    ['national_insurance', 'National Insurance', totals.national_insurance],
    ['pension', 'Pension', pension, `${pounds(totals.pension_employee)} from you, ${pounds(totals.pension_employer)} from your employer`],
    ['other_deductions', 'Other deductions', totals.other_deductions],
    ['net_pay', 'Net pay', totals.net_pay, `from ${pounds(totals.gross_pay)} gross`],
  ];
  return (
    <dl className="payslip-totals">
      {tiles.map(([key, label, value, sub]) => (
        <div key={key}>
          <dt><Term meaning={MEANINGS[key]}>{label}</Term></dt>
          <dd>{pounds(value)}{sub && <span>{sub}</span>}</dd>
        </div>
      ))}
    </dl>
  );
}

function YearsTable({ years, total }) {
  return (
    <div className="pay-table-wrap">
      <table className="pay-table" aria-label="Totals by tax year">
        <thead>
          <tr>
            <th scope="col"><Term meaning={MEANINGS.tax_year}>Tax year</Term></th>
            {COLUMNS.map(c => <th key={c.key} scope="col" className="num"><Term meaning={MEANINGS[c.key]}>{c.label}</Term></th>)}
          </tr>
        </thead>
        <tbody>
          {[...years, { ...total, tax_year: 'All time' }].map(y => (
            <tr key={y.tax_year}>
              <th scope="row">{y.tax_year} <span className="pay-table__muted">({count(y.count)})</span></th>
              {COLUMNS.map(c => <td key={c.key} className="num">{pounds(y[c.key])}</td>)}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default function Payslips() {
  const { payslips, tax_years: years, total, loading, error, save, chooseTransaction, remove } = usePayslips();
  const [chosenYear, setYear] = useState(null);
  // { type: 'add' } | { type: 'edit' | 'match' | 'remove', payslip } | null
  const [open, setOpen] = useState(null);
  const close = () => setOpen(null);

  // Starts on the latest tax year; falls back to it if the chosen one no longer has payslips.
  const year = chosenYear === ALL || years.some(y => y.tax_year === chosenYear) ? chosenYear : years[0]?.tax_year;
  const totals = year === ALL ? total : years.find(y => y.tax_year === year);
  const shown = year === ALL ? payslips : payslips.filter(p => p.tax_year === year);

  return (
    <section className="dash-card" aria-labelledby="payslips-title">
      <header className="dash-card__header payslips__header">
        <div>
          <h2 id="payslips-title" className="dash-card__title">Payslips</h2>
          <p className="dash-card__subtitle">
            What comes off your pay before it reaches your bank. Each payslip is checked against the money you received.
          </p>
        </div>
        <div className="payslips__actions">
          {years.length > 0 && (
            <select className="pc-select" aria-label="Tax year" value={year} onChange={e => setYear(e.target.value)}>
              {years.map(y => <option key={y.tax_year} value={y.tax_year}>Tax year {y.tax_year}</option>)}
              <option value={ALL}>All time</option>
            </select>
          )}
          <button type="button" className="button" onClick={() => setOpen({ type: 'add' })}>+ Add payslip</button>
        </div>
      </header>

      {error && <p className="pc-error" role="alert">{error}</p>}
      {!loading && !error && payslips.length === 0 && (
        <p className="pay-empty">
          No payslips yet. Add one as a PDF to see your income tax, National Insurance and pension. It’s read on this
          computer, and only the figures you confirm are kept.
        </p>
      )}

      {totals && (
        <>
          <Totals totals={totals} />
          {year === ALL && years.length > 1 && <YearsTable years={years} total={total} />}
          <div className="pay-table-wrap">
            <table className="pay-table payslip-table" aria-label="Payslips">
              <thead>
                <tr>
                  <th scope="col"><Term meaning={MEANINGS.pay_date}>Pay date</Term></th>
                  {COLUMNS.map(c => <th key={c.key} scope="col" className="num"><Term meaning={MEANINGS[c.key]}>{c.label}</Term></th>)}
                  <th scope="col"><Term meaning={MEANINGS.checks}>Checks</Term></th>
                  <th scope="col"><span className="pay-sr-only">Actions</span></th>
                </tr>
              </thead>
              <tbody>
                {shown.map(p => {
                  const day = dayLabel(p.pay_date);
                  const names = p.deductions.map(d => (p.deductions.length > 1 ? `${d.name} ${pounds(d.amount)}` : d.name)).join(', ');
                  const t = p.bank.transaction;
                  return (
                    <tr key={p.id}>
                      <th scope="row">
                        {day}
                        <span className="payslip-table__sub">{p.employer}</span>
                        {p.period && <span className="payslip-table__sub">{p.period}</span>}
                      </th>
                      {COLUMNS.map(c => (
                        <td key={c.key} className="num">
                          {p[c.key] === null ? <span className="pay-table__muted">—</span> : pounds(p[c.key])}
                          {c.key === 'other_deductions' && names && <span className="payslip-table__sub">{names}</span>}
                        </td>
                      ))}
                      <td className="payslip-table__checks">
                        <Check {...sumCheck(p.unexplained)} />
                        <Check {...bankCheck(p.bank)} />
                        <span className="payslip-table__sub">
                          {t && `${pounds(t.amount)} on ${dayLabel(t.date)}, ${t.description} `}
                          <button type="button" className="link-button" onClick={() => setOpen({ type: 'match', payslip: p })}
                            aria-label={`Choose the transaction for ${day}`}>
                            {t ? 'Change' : 'Choose…'}
                          </button>
                        </span>
                      </td>
                      <td>
                        <div className="ledger-row__actions">
                          <button type="button" className="ledger-row__action" title="Edit" aria-label={`Edit payslip for ${day}`}
                            onClick={() => setOpen({ type: 'edit', payslip: p })}>✏️</button>
                          <button type="button" className="ledger-row__action ledger-row__action--delete" title="Remove"
                            aria-label={`Remove payslip for ${day}`} onClick={() => setOpen({ type: 'remove', payslip: p })}>🗑️</button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </>
      )}

      {(open?.type === 'add' || open?.type === 'edit') && (
        <PayslipDialog
          payslip={open.payslip}
          onSave={async (payload) => { await save(payload, open.payslip?.id); }}
          onClose={close}
        />
      )}
      {open?.type === 'match' && (
        <PayslipMatchDialog
          payslip={open.payslip}
          onChoose={id => chooseTransaction(open.payslip.id, id)}
          onClose={close}
        />
      )}
      <ConfirmationModal
        isOpen={open?.type === 'remove'}
        title="Remove this payslip?"
        message={open?.type === 'remove'
          ? `The figures for ${dayLabel(open.payslip.pay_date)} will be deleted, and its pension will no longer count in Investments. Your bank transactions don’t change.`
          : ''}
        confirmText="Remove"
        onConfirm={async () => { const { id } = open.payslip; close(); await remove(id); }}
        onCancel={close}
      />
    </section>
  );
}
