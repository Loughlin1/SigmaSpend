// Export the Overview's figures for a month, a year or any dates, as a PDF or CSV.
import { useId, useState } from 'react';
import { expenseApi } from '../../../api/client';
import FormDialog, { DialogField } from '../../../components/ui/FormDialog';
import FormatField from '../../../components/export/FormatField';
import { downloadCsv, fileSlug } from '../../../utils/csv';
import { customPeriod, periodChoices, rangeError, spendingCsv, spendingReport } from '../utils/spendingReport';
import SpendingReport from './SpendingReport';
import '../../../styles/printReport.css';

export default function SpendingExportDialog({ month, currentKey, onClose }) {
  const choices = periodChoices(month, currentKey);
  const [choice, setChoice] = useState('month');
  const [start, setStart] = useState(choices[0].start_date);
  const [end, setEnd] = useState(choices[0].end_date);
  const [format, setFormat] = useState('pdf');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [printing, setPrinting] = useState(null);
  const id = useId();
  const dateError = choice === 'custom' ? rangeError(start, end) : null;

  const submit = async () => {
    if (dateError) return;
    const period = choice === 'custom' ? customPeriod(start, end) : choices.find(c => c.value === choice);
    const fileName = `sigmaspend-summary-${fileSlug(period.label)}`;
    setLoading(true);
    setError(null);
    try {
      const report = spendingReport(await expenseApi.getSummary({
        group_by: 'month', start_date: period.start_date, end_date: period.end_date,
      }));
      if (!report.months.length) {
        setError('There are no transactions in this period.');
      } else if (format === 'csv') {
        const { headers, rows } = spendingCsv(report);
        downloadCsv(fileName, headers, rows);
        onClose();
        return;
      } else {
        setPrinting({ report, periodLabel: period.label, fileName });
      }
    } catch {
      setError('Couldn’t load the figures. Check the backend is running, then try again.');
    }
    setLoading(false);
  };

  return (
    <>
      <FormDialog
        title="Export summary"
        submitLabel={format === 'pdf' ? 'Create PDF' : 'Download CSV'}
        savingLabel="Preparing…"
        saving={loading}
        error={error}
        onSubmit={submit}
        onClose={onClose}
      >
        <DialogField id={`${id}-period`} label="Period">
          <select id={`${id}-period`} className="import-dialog__control" value={choice} onChange={e => { setChoice(e.target.value); setError(null); }}>
            {choices.map(c => <option key={c.value} value={c.value}>{c.label}</option>)}
            <option value="custom">Choose dates…</option>
          </select>
        </DialogField>
        {choice === 'custom' && (
          <div className="import-dialog__row">
            <DialogField id={`${id}-start`} label="From">
              <input id={`${id}-start`} type="date" className="import-dialog__control" value={start} onChange={e => setStart(e.target.value)} />
            </DialogField>
            <DialogField id={`${id}-end`} label="To" error={dateError}>
              <input
                id={`${id}-end`}
                type="date"
                className={`import-dialog__control${dateError ? ' import-dialog__control--invalid' : ''}`}
                value={end}
                min={start || undefined}
                onChange={e => setEnd(e.target.value)}
                aria-invalid={!!dateError}
                aria-describedby={dateError ? `${id}-end-err` : undefined}
              />
            </DialogField>
          </div>
        )}
        <FormatField value={format} onChange={setFormat} />
        <span className="import-dialog__hint">
          Has totals by category and month. Leaves out account names, notes and individual transactions.
        </span>
      </FormDialog>
      {printing && <SpendingReport {...printing} onDone={onClose} />}
    </>
  );
}
