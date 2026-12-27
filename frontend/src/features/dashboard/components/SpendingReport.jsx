// The Overview's summary for a period, laid out for paper.
import PrintReport, { ReportFigures, ReportTable } from '../../../components/export/PrintReport';
import { formatGBP, monthLabel } from '../utils/dashboard';

const money = (v) => formatGBP(v, { decimals: 2 });
const percent = (share) => `${(share * 100).toFixed(1)}%`;

function categoryRows(categories, total, withShare) {
  const cells = (name, item) => [name, money(item.total), ...(withShare ? [percent(item.share)] : [])];
  return [
    ...categories.flatMap(c => [
      { key: c.name, cells: cells(c.name, c) },
      ...(c.lines.some(l => l.sub) ? c.lines : []).map(l => ({
        key: `${c.name}›${l.sub ?? ''}`, kind: 'sub', cells: cells(l.sub ?? 'Other', l),
      })),
    ]),
    { key: 'total', kind: 'total', cells: ['Total', money(total), ...(withShare ? ['100%'] : [])] },
  ];
}

export default function SpendingReport({ report, periodLabel, fileName, onDone }) {
  const { totals, months } = report;
  const columns = (withShare, label) => [
    { label: 'Category' }, { label, num: true }, ...(withShare ? [{ label: 'Share', num: true }] : []),
  ];
  return (
    <PrintReport fileName={fileName} title="Spending summary" subtitle={periodLabel} onDone={onDone}>
      <ReportFigures items={[
        ['Spent', money(totals.expenses)],
        ['Income', money(totals.income)],
        ['Saved', money(totals.saved)],
        ['Net (income less spending)', formatGBP(totals.net, { decimals: 2, signed: true })],
      ]} />
      {report.spending.length > 0 && (
        <ReportTable title="Spending by category" columns={columns(true, 'Spent')} rows={categoryRows(report.spending, totals.expenses, true)} />
      )}
      {report.income.length > 0 && (
        <ReportTable title="Income by category" columns={columns(true, 'Received')} rows={categoryRows(report.income, totals.income, true)} />
      )}
      {report.saved.length > 0 && (
        <ReportTable title="Saved" columns={columns(false, 'Put in, less taken out')} rows={categoryRows(report.saved, totals.saved, false)} />
      )}
      {months.length > 1 && (
        <ReportTable
          title="Month by month"
          columns={[{ label: 'Month' }, ...['Spent', 'Income', 'Saved', 'Net'].map(label => ({ label, num: true }))]}
          rows={[
            ...months.map(m => ({ key: m.month, cells: [monthLabel(m.month), money(m.expenses), money(m.income), money(m.saved), money(m.net)] })),
            { key: 'total', kind: 'total', cells: ['Total', money(totals.expenses), money(totals.income), money(totals.saved), money(totals.net)] },
          ]}
        />
      )}
    </PrintReport>
  );
}
