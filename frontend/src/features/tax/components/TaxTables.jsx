// The four tables behind the estimate: pay, interest, income and capital gains.
import { useState } from 'react';
import { Link } from 'react-router';
import CategoryPicker from '../../../components/ui/CategoryPicker/CategoryPicker';
import Term from '../../../components/ui/Term';
import { dayLabel } from '../../investments/investmentMath';
import { pounds } from '../../pay/payslipUtils';
import { MEANINGS, hasExpenses, kindLabel } from '../taxUtils';
import '../../../styles/lists.css';

const PAY_COLUMNS = [
  { key: 'gross_pay', label: 'Gross pay' },
  { key: 'taxable_pay', label: 'Taxable pay' },
  { key: 'income_tax', label: 'PAYE tax' },
  { key: 'national_insurance', label: 'NI' },
  { key: 'pension_employee', label: 'Pension contribution' },
  { key: 'net_pay', label: 'Net pay' },
];
const monthName = (day) => new Date(`${day}T00:00`).toLocaleDateString('en-GB', { month: 'long', year: 'numeric' });
const Empty = () => <span className="pay-table__muted">—</span>;

function Card({ id, title, subtitle, action, children }) {
  return (
    <section className="dash-card" aria-labelledby={id}>
      <header className="dash-card__header tax-card__header">
        <div>
          <h2 id={id} className="dash-card__title">{title}</h2>
          <p className="dash-card__subtitle">{subtitle}</p>
        </div>
        {action}
      </header>
      {children}
    </section>
  );
}

function RowActions({ entry, label, onEdit, onRemove }) {
  return (
    <div className="ledger-row__actions">
      <button type="button" className="ledger-row__action" title="Edit" aria-label={`Edit ${label}`} onClick={() => onEdit(entry)}>✏️</button>
      <button type="button" className="ledger-row__action ledger-row__action--delete" title="Remove" aria-label={`Remove ${label}`}
        onClick={() => onRemove(entry)}>🗑️</button>
    </div>
  );
}

export function PayTable({ data }) {
  const { pay, pay_totals: totals } = data;
  return (
    <Card id="tax-pay-title" title="Pay" subtitle={<>From your payslips. Add or correct them on the <Link to="/pay">Pay page</Link>.</>}>
      {pay.length === 0 ? <p className="pay-empty">No payslips with a pay date in this tax year.</p> : (
        <div className="pay-table-wrap">
          <table className="pay-table payslip-table" aria-label="Pay">
            <thead>
              <tr>
                <th scope="col">Month</th>
                {PAY_COLUMNS.map(c => <th key={c.key} scope="col" className="num"><Term meaning={MEANINGS[c.key]}>{c.label}</Term></th>)}
                <th scope="col"><Term meaning={MEANINGS.tax_code}>Tax code</Term></th>
                <th scope="col"><Term meaning={MEANINGS.ni_code}>NI code</Term></th>
              </tr>
            </thead>
            <tbody>
              {pay.map(p => (
                <tr key={p.payslip_id}>
                  <th scope="row">
                    {monthName(p.pay_date)}
                    <span className="payslip-table__sub">{p.employer}, {dayLabel(p.pay_date)}</span>
                  </th>
                  {PAY_COLUMNS.map(c => (
                    <td key={c.key} className="num">
                      {p[c.key] === null ? <Empty /> : pounds(p[c.key])}
                      {c.key === 'taxable_pay' && p.taxable_worked_out && <span className="payslip-table__sub">worked out</span>}
                    </td>
                  ))}
                  <td>{p.tax_code ?? <Empty />}</td>
                  <td>{p.ni_code ?? <Empty />}</td>
                </tr>
              ))}
              <tr className="tax-total">
                <th scope="row">Total</th>
                {PAY_COLUMNS.map(c => <td key={c.key} className="num">{pounds(totals[c.key])}</td>)}
                <td /><td />
              </tr>
            </tbody>
          </table>
        </div>
      )}
      {pay.some(p => p.taxable_worked_out) && (
        <p className="tax-note">“Worked out” means the payslip has no taxable pay saved, so it’s gross pay less your pension. Edit the payslip to add the printed figure.</p>
      )}
    </Card>
  );
}

function InterestCategories({ data, categories, onChange }) {
  const [editing, setEditing] = useState(false);
  // Subcategories come inside their parent. Ones since deleted are left out.
  const known = categories.flatMap(c => [c, ...(c.subcategories ?? [])]).filter(c => data.interest_category_ids.includes(c.id));
  const open = editing || known.length === 0;
  return (
    <div className="pay-received__choose">
      {known.length > 0 && (
        <p className="pay-received__chosen">
          <span className="pay-received__chosen-label">Categories that count as interest:</span>{' '}
          <span>{known.map(c => c.name).join(', ')}{data.interest_categories_suggested && ' (suggested)'}</span>
          <button type="button" className="link-button" aria-expanded={open} aria-controls="interest-categories-panel"
            onClick={() => setEditing(e => !e)}>{editing ? 'Done' : 'Change'}</button>
        </p>
      )}
      {open && (
        <div id="interest-categories-panel" className="pay-received__picker">
          <label htmlFor="interest-categories" className={known.length ? 'pay-sr-only' : 'pc-field__label'}>Categories that count as interest</label>
          <CategoryPicker
            id="interest-categories"
            categories={categories}
            multiple
            value={known.map(c => c.id).join(',')}
            onChange={v => onChange(v ? v.split(',').map(Number).filter(Boolean) : [])}
            uncategorizedValue={null}
            placeholder="Choose categories…"
            ariaLabel="Categories that count as interest"
          />
        </div>
      )}
    </div>
  );
}

export function InterestTable({ data, categories, onCategoriesChange, onTaxFreeChange, onAdd, onEdit, onRemove }) {
  const { interest, interest_total: total, interest_taxable: taxable } = data;
  return (
    <Card id="tax-interest-title" title="Interest" subtitle="From your bank transactions, plus any accounts you add by hand."
      action={<button type="button" className="button" onClick={onAdd}>+ Add interest</button>}>
      <InterestCategories data={data} categories={categories} onChange={onCategoriesChange} />
      {interest.length === 0 ? <p className="pay-empty">No interest in this tax year.</p> : (
        <div className="pay-table-wrap">
          <table className="pay-table payslip-table" aria-label="Interest">
            <thead>
              <tr>
                <th scope="col">Account</th><th scope="col" className="num">Interest</th>
                <th scope="col"><Term meaning={MEANINGS.tax_free}>Tax-free</Term></th>
                <th scope="col"><span className="pay-sr-only">Actions</span></th>
              </tr>
            </thead>
            <tbody>
              {interest.map(r => (
                <tr key={r.entry_id ? `e${r.entry_id}` : `b${r.bank_account_id}`}>
                  <th scope="row">{r.name}{r.entry_id && <span className="payslip-table__sub">Added by hand</span>}</th>
                  <td className="num">{pounds(r.amount)}</td>
                  <td>
                    {r.entry_id ? (r.tax_free ? 'Yes' : 'No') : (
                      <input type="checkbox" checked={r.tax_free} aria-label={`${r.name} interest is tax-free`}
                        onChange={e => onTaxFreeChange(r.bank_account_id, e.target.checked)} />
                    )}
                  </td>
                  <td>{r.entry_id && (
                    <RowActions entry={{ ...r, id: r.entry_id, kind: 'interest' }} label={`${r.name} interest`} onEdit={onEdit} onRemove={onRemove} />
                  )}</td>
                </tr>
              ))}
              <tr className="tax-total">
                <th scope="row">Total{taxable !== total && <span className="payslip-table__sub">{pounds(taxable)} taxable</span>}</th>
                <td className="num">{pounds(total)}</td><td /><td />
              </tr>
            </tbody>
          </table>
        </div>
      )}
    </Card>
  );
}

const incomeDetail = (e) => [
  kindLabel(e.kind),
  hasExpenses(e.kind) && e.expenses > 0 && `${pounds(e.expenses)} expenses`,
  e.tax_free && 'tax-free',
].filter(Boolean).join(', ');

export function IncomeTable({ data, onAdd, onEdit, onRemove }) {
  const { entries, pay_totals: pay, interest_total: interest } = data;
  const total = entries.reduce((sum, e) => sum + Math.round(e.amount * 100), Math.round(pay.taxable_pay * 100) + Math.round(interest * 100)) / 100;
  return (
    <Card id="tax-income-title" title="Income" subtitle="Pay and interest from the tables above, plus anything else you add."
      action={<button type="button" className="button" onClick={onAdd}>+ Add income</button>}>
      <div className="pay-table-wrap">
        <table className="pay-table payslip-table" aria-label="Income">
          <thead>
            <tr><th scope="col">Income</th><th scope="col" className="num">Amount</th><th scope="col"><span className="pay-sr-only">Actions</span></th></tr>
          </thead>
          <tbody>
            <tr><th scope="row">Pay<span className="payslip-table__sub">Taxable pay</span></th><td className="num">{pounds(pay.taxable_pay)}</td><td /></tr>
            <tr><th scope="row">Interest</th><td className="num">{pounds(interest)}</td><td /></tr>
            {entries.map(e => (
              <tr key={e.id}>
                <th scope="row">{e.name}<span className="payslip-table__sub">{incomeDetail(e)}</span></th>
                <td className="num">{pounds(e.amount)}</td>
                <td><RowActions entry={e} label={e.name} onEdit={onEdit} onRemove={onRemove} /></td>
              </tr>
            ))}
            <tr className="tax-total"><th scope="row">Total</th><td className="num">{pounds(total)}</td><td /></tr>
          </tbody>
        </table>
      </div>
    </Card>
  );
}

export function GainsTable({ data, onAdd, onEdit, onRemove }) {
  const { gains, gains_total: total } = data;
  return (
    <Card id="tax-gains-title" title="Capital gains" subtitle="Profits and losses from selling investments, by account."
      action={<button type="button" className="button" onClick={onAdd}>+ Add capital gain</button>}>
      {gains.length === 0 ? <p className="pay-empty">No capital gains added for this tax year.</p> : (
        <div className="pay-table-wrap">
          <table className="pay-table payslip-table" aria-label="Capital gains">
            <thead>
              <tr>
                <th scope="col">Account</th><th scope="col" className="num"><Term meaning={MEANINGS.capital_gains}>Capital gains</Term></th>
                <th scope="col"><span className="pay-sr-only">Actions</span></th>
              </tr>
            </thead>
            <tbody>
              {gains.map(g => {
                const detail = [g.before_rate_change && 'Sold before 30 October 2024', g.tax_free && 'Tax-free'].filter(Boolean).join(', ');
                return (
                  <tr key={g.id}>
                    <th scope="row">{g.name}{detail && <span className="payslip-table__sub">{detail}</span>}</th>
                    <td className="num">{pounds(g.amount)}</td>
                    <td><RowActions entry={g} label={`${g.name} capital gain`} onEdit={onEdit} onRemove={onRemove} /></td>
                  </tr>
                );
              })}
              <tr className="tax-total"><th scope="row">Total</th><td className="num">{pounds(total)}</td><td /></tr>
            </tbody>
          </table>
        </div>
      )}
    </Card>
  );
}
