// The Tax page: pick a tax year, then see its estimate and the tables it's built from.
import { useState } from 'react';
import ConfirmationModal from '../../../components/ui/ConfirmationModal';
import { pounds } from '../../pay/payslipUtils';
import useTaxYear from '../hooks/useTaxYear';
import TaxEntryDialog from './TaxEntryDialog';
import TaxEstimate from './TaxEstimate';
import TaxExportDialog from './TaxExportDialog';
import { GainsTable, IncomeTable, InterestTable, PayTable } from './TaxTables';
import '../../../styles/pay.css';
import '../../../styles/tax.css';

const yearLabel = (y) => `${y}/${String((y + 1) % 100).padStart(2, '0')}`;

export default function TaxOverview({ categories }) {
  const {
    data, loading, error, chooseYear, saveEntry, removeEntry, setInterestTaxFree, setInterestCategories,
  } = useTaxYear();
  // { type: 'add', kind } | { type: 'edit' | 'remove', entry } | { type: 'export' } | null
  const [open, setOpen] = useState(null);
  const close = () => setOpen(null);
  const edit = (entry) => setOpen({ type: 'edit', entry });
  const remove = (entry) => setOpen({ type: 'remove', entry });
  const add = (kind) => () => setOpen({ type: 'add', kind });

  if (!data) return error ? <p className="pc-error" role="alert">{error}</p> : <p className="pay-empty">Loading…</p>;

  return (
    <div className="tax-page" aria-busy={loading}>
      <div className="tax-page__year">
        <label htmlFor="tax-year">Tax year</label>
        <select id="tax-year" className="pc-select" value={data.start_year} onChange={e => chooseYear(Number(e.target.value))}>
          {data.years.map(y => <option key={y} value={y}>{yearLabel(y)}</option>)}
        </select>
        <span className="pay-table__muted">6 April to 5 April</span>
        <button type="button" className="inlineButton tax-page__export" disabled={loading} onClick={() => setOpen({ type: 'export' })}>
          Export tax year
        </button>
      </div>
      {error && <p className="pc-error" role="alert">{error}</p>}

      <TaxEstimate data={data} />
      <PayTable data={data} />
      <div className="tax-page__pair">
        <InterestTable data={data} categories={categories} onCategoriesChange={setInterestCategories} onTaxFreeChange={setInterestTaxFree}
          onAdd={add('interest')} onEdit={edit} onRemove={remove} />
        <GainsTable data={data} onAdd={add('capital_gains')} onEdit={edit} onRemove={remove} />
      </div>
      <IncomeTable data={data} onAdd={add('dividends')} onEdit={edit} onRemove={remove} />

      {(open?.type === 'add' || open?.type === 'edit') && (
        <TaxEntryDialog kind={open.kind} entry={open.entry} startYear={data.start_year} taxYear={data.tax_year} onSave={saveEntry} onClose={close} />
      )}
      {open?.type === 'export' && <TaxExportDialog data={data} onClose={close} />}
      <ConfirmationModal
        isOpen={open?.type === 'remove'}
        title="Remove this entry?"
        message={open?.type === 'remove' ? `${open.entry.name}, ${pounds(open.entry.amount)}, will be deleted from ${data.tax_year}.` : ''}
        confirmText="Remove"
        onConfirm={async () => { const { id } = open.entry; close(); await removeEntry(id); }}
        onCancel={close}
      />
    </div>
  );
}
