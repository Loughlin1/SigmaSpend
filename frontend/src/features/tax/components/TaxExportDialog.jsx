// Export a tax year: everything in one PDF, or a table at a time as CSV (a CSV holds one table).
import { useId, useState } from 'react';
import FormDialog, { DialogField } from '../../../components/ui/FormDialog';
import FormatField from '../../../components/export/FormatField';
import { downloadCsv } from '../../../utils/csv';
import { taxCsvTables, taxFileName } from '../taxPack';
import TaxReport from './TaxReport';
import '../../../styles/printReport.css';

export default function TaxExportDialog({ data, onClose }) {
  const tables = taxCsvTables(data);
  const [format, setFormat] = useState('pdf');
  const [chosen, setChosen] = useState(tables[0]?.key);
  const [downloaded, setDownloaded] = useState([]);
  const [printing, setPrinting] = useState(false);
  const id = useId();
  const csv = format === 'csv';
  const table = tables.find(t => t.key === chosen);

  const submit = () => {
    if (!csv) { setPrinting(true); return; }
    if (!table) return;
    downloadCsv(taxFileName(data, table.key), table.headers, table.rows);
    // Stays open, moving on to the next table, as an accountant is likely to want them all.
    const done = [...downloaded.filter(k => k !== table.key), table.key];
    setDownloaded(done);
    setChosen(tables.find(t => !done.includes(t.key))?.key ?? table.key);
  };

  return (
    <>
      <FormDialog
        title={`Export tax year ${data.tax_year}`}
        submitLabel={csv ? 'Download CSV' : 'Create PDF'}
        saving={printing}
        savingLabel="Preparing…"
        error={csv && !tables.length ? 'There’s nothing in this tax year to export.' : null}
        onSubmit={submit}
        onClose={onClose}
      >
        <FormatField value={format} onChange={setFormat} />
        {csv && tables.length > 0 && (
          <DialogField id={`${id}-table`} label="Table" hint="Each table is its own file.">
            <select id={`${id}-table`} className="import-dialog__control" value={chosen} onChange={e => setChosen(e.target.value)}>
              {tables.map(t => <option key={t.key} value={t.key}>{t.label}{downloaded.includes(t.key) ? ' (downloaded)' : ''}</option>)}
            </select>
          </DialogField>
        )}
        <span className="import-dialog__hint" role="status">
          {csv && downloaded.length > 0
            ? `Downloaded ${downloaded.length} of ${tables.length} tables.`
            : 'Includes your employer, tax codes and account names, so only send it to someone you trust with them.'}
        </span>
      </FormDialog>
      {printing && <TaxReport data={data} fileName={taxFileName(data)} onDone={onClose} />}
    </>
  );
}
