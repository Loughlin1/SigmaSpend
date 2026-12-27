// Export what one trip cost, as a PDF or CSV. Notes and individual transactions are left out
// unless they're ticked, as the file is likely to be sent to someone else.
import { useState } from 'react';
import { expenseApi, holidaysApi } from '../../../api/client';
import FormDialog from '../../../components/ui/FormDialog';
import FormatField from '../../../components/export/FormatField';
import { downloadCsv, fileSlug } from '../../../utils/csv';
import { tripBreakdown } from '../holidayUtils';
import { loadTripExpenses, tripCategories, tripTransactions } from '../tripReport';
import TripReport from './TripReport';
import '../../../styles/printReport.css';

export default function TripExportDialog({ holiday, onClose }) {
  const [format, setFormat] = useState('pdf');
  const [withTransactions, setWithTransactions] = useState(false);
  const [withNotes, setWithNotes] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [printing, setPrinting] = useState(null);
  const csv = format === 'csv';

  const submit = async () => {
    const fileName = `sigmaspend-trip-${fileSlug(holiday.name) || holiday.id}`;
    setLoading(true);
    setError(null);
    try {
      const [summary, expenses] = await Promise.all([
        holidaysApi.getSummary(holiday.id),
        withTransactions ? loadTripExpenses(expenseApi.getAll, holiday.id) : null,
      ]);
      const categories = tripCategories(tripBreakdown(summary ?? []), Number(holiday.total_spend) || 0);
      const transactions = expenses && tripTransactions(expenses, holiday.id);
      if (!csv) {
        setPrinting({ categories, transactions, includeNotes: withNotes, fileName });
        setLoading(false);
        return;
      }
      if (transactions) {
        downloadCsv(fileName, ['Date', 'Description', 'Category', 'Subcategory', 'Cost'],
          transactions.map(t => [t.date, t.description, t.category, t.subcategory, t.amount]));
      } else {
        downloadCsv(fileName, ['Category', 'Subcategory', 'Cost'], [
          ...categories.items.map(i => [i.category, i.subcategory, i.amount]),
          ...(categories.paidBack ? [['Other money paid back', null, categories.paidBack]] : []),
          ['Total', null, Number(holiday.total_spend) || 0],
        ]);
      }
      onClose();
    } catch {
      setError('Couldn’t load this trip’s spending. Check the backend is running, then try again.');
      setLoading(false);
    }
  };

  return (
    <>
      <FormDialog
        title={`Export ${holiday.name}`}
        submitLabel={csv ? 'Download CSV' : 'Create PDF'}
        savingLabel="Preparing…"
        saving={loading}
        error={error}
        onSubmit={submit}
        onClose={onClose}
      >
        <FormatField value={format} onChange={setFormat} />
        <label className="import-dialog__check">
          <input type="checkbox" checked={withTransactions} onChange={e => setWithTransactions(e.target.checked)} />
          <span>{csv ? 'List each transaction instead of category totals' : 'Include a list of the transactions'}</span>
        </label>
        {!csv && holiday.notes && (
          <label className="import-dialog__check">
            <input type="checkbox" checked={withNotes} onChange={e => setWithNotes(e.target.checked)} />
            <span>Include your notes about the trip</span>
          </label>
        )}
        <span className="import-dialog__hint">Account names and notes on transactions are never included.</span>
      </FormDialog>
      {printing && <TripReport holiday={holiday} {...printing} onDone={onClose} />}
    </>
  );
}
