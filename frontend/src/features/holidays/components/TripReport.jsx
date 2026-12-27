// One trip's cost, laid out for paper.
import PrintReport, { ReportFigures, ReportTable } from '../../../components/export/PrintReport';
import { formatGBP } from '../../dashboard/utils/dashboard';
import { formatTripDates, nights } from '../holidayUtils';

const money = (v) => formatGBP(v, { decimals: 2 });
const label = (item) => [item.category, item.subcategory].filter(Boolean).join(' › ');

export default function TripReport({ holiday, categories, transactions, includeNotes, fileName, onDone }) {
  const total = Number(holiday.total_spend) || 0;
  const n = nights(holiday.start_date, holiday.end_date);
  const { items, paidBack } = categories;
  return (
    <PrintReport
      fileName={fileName}
      title={holiday.name}
      subtitle={[holiday.destination, formatTripDates(holiday.start_date, holiday.end_date)].filter(Boolean).join(' · ')}
      onDone={onDone}
    >
      <ReportFigures items={[
        total < 0 ? ['Paid back beyond the cost', money(-total)] : ['Total cost', money(total)],
        ...(n > 0 ? [['Nights', n]] : []),
        ...(n > 0 && total > 0 ? [['Cost per night', money(total / n)]] : []),
      ]} />
      {includeNotes && holiday.notes && <p className="print-report__note">{holiday.notes}</p>}
      <ReportTable
        title="Cost by category"
        columns={[{ label: 'Category' }, { label: 'Cost', num: true }, { label: 'Share', num: true }]}
        rows={[
          ...items.map(i => ({ key: i.key, cells: [label(i), money(i.amount), `${(i.share * 100).toFixed(1)}%`] })),
          ...(paidBack ? [{ key: 'paid-back', cells: ['Other money paid back', money(paidBack), ''] }] : []),
          { key: 'total', kind: 'total', cells: ['Total', money(total), ''] },
        ]}
      />
      {transactions && (
        <ReportTable
          title="Transactions"
          columns={[{ label: 'Date' }, { label: 'Description' }, { label: 'Category' }, { label: 'Cost', num: true }]}
          rows={[
            ...transactions.map(t => ({ key: t.key, cells: [t.date, t.description, label(t), money(t.amount)] })),
            { key: 'total', kind: 'total', cells: ['Total', '', '', money(transactions.reduce((s, t) => s + t.amount, 0))] },
          ]}
        />
      )}
    </PrintReport>
  );
}
