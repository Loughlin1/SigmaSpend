// src/features/budget/components/BudgetSection.jsx
// The Budget page's content. The view and period live in the URL
// (?month=2026-09, ?view=year&year=2026, ?view=range&from=2026-01&to=2026-06),
// so Back, reloads and links all keep them. With no month, it shows last month.
import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router';
import useBudget from '../hooks/useBudget';
import BudgetSummary from './BudgetSummary';
import BudgetTable, { WholeCategoryBudgets } from './BudgetTable';
import BudgetPeriodTable from './BudgetPeriodTable';
import { budgetCsv, budgetFileName } from '../budgetCsv';
import { linesWithSpent, monthRange, wholeCategories } from '../budgetMath';
import { downloadCsv } from '../../../utils/csv';
import { payForMonth } from '../../../utils/pay';
import { isMonthKey, monthBounds, monthLabel, shiftMonth, toMonthKey } from '../../dashboard/utils/dashboard';
import '../../../styles/dashboard.css';
import '../../../styles/budget.css';

const VIEWS = [
  { key: 'month', label: 'Month' },
  { key: 'year', label: 'Year' },
  { key: 'range', label: 'Range' },
];

const isYear = (v) => /^\d{4}$/.test(v ?? '');

function Stepper({ label, value, onPrev, onNext, nextDisabled, prevLabel, nextLabel }) {
  return (
    <div className="month-switcher" role="group" aria-label={label}>
      <button type="button" className="month-switcher__step" onClick={onPrev} aria-label={prevLabel}>‹</button>
      <h2 className="month-switcher__label" aria-live="polite">{value}</h2>
      <button type="button" className="month-switcher__step" onClick={onNext} disabled={nextDisabled} aria-label={nextLabel}>›</button>
    </div>
  );
}

export default function BudgetSection({ categories = [], onCategoryUpdated, onDrillDown, today }) {
  const {
    budgets, updateBudget,
    bucketBudgets, updateBucketBudget,
    actuals, subActuals, fetchActuals,
    payPeriods,
    updateBucket,
    loading, error,
    fetchRangeActuals,
  } = useBudget();

  const currentKey = toMonthKey(today ?? new Date());
  const currentYear = Number(currentKey.slice(0, 4));
  const [params, setParams] = useSearchParams();
  const [showEmpty, setShowEmpty] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [exportError, setExportError] = useState(false);

  const view = VIEWS.some(v => v.key === params.get('view')) ? params.get('view') : 'month';
  const monthParam = params.get('month');
  const month = isMonthKey(monthParam) && monthParam <= currentKey ? monthParam : shiftMonth(currentKey, -1);
  const year = isYear(params.get('year')) && Number(params.get('year')) <= currentYear ? Number(params.get('year')) : currentYear;
  const from = isMonthKey(params.get('from')) ? params.get('from') : shiftMonth(currentKey, -11);
  const to = isMonthKey(params.get('to')) ? params.get('to') : currentKey;

  const update = (changes) => {
    const next = new URLSearchParams(params);
    Object.entries(changes).forEach(([k, v]) => (v === null ? next.delete(k) : next.set(k, v)));
    setParams(next, { replace: true, preventScrollReset: true });
  };

  const range = monthBounds(month);
  // The take-home pay that applied in this month, not today's.
  const pay = payForMonth(payPeriods, month);
  const monthlyIncome = pay?.monthly_net_income > 0 ? pay.monthly_net_income : '';
  useEffect(() => { fetchActuals(monthBounds(month)); }, [fetchActuals, month]);

  const parents = useMemo(() => categories.filter(c => !c.parent_id), [categories]);
  const lines = useMemo(() => linesWithSpent(parents, actuals, subActuals), [parents, actuals, subActuals]);
  const wholes = useMemo(() => wholeCategories(parents, lines), [parents, lines]);

  const periodMonths = view === 'year'
    ? monthRange(`${year}-01`, `${year}-12`)
    : view === 'range' ? monthRange(from, to) : [];

  const handleBucketChange = async (categoryId, bucket) => {
    await updateBucket(categoryId, bucket);
    onCategoryUpdated?.();
    fetchActuals(range); // what counts as saved depends on the bucket
  };

  const exportCsv = async () => {
    const months = view === 'month' ? [month] : periodMonths;
    setExporting(true);
    setExportError(false);
    try {
      const data = await fetchRangeActuals(monthBounds(months[0]).start_date, monthBounds(months.at(-1)).end_date);
      const { headers, rows } = budgetCsv({ categories: parents, budgets, months, data, showEmpty, currentKey });
      downloadCsv(budgetFileName(months), headers, rows);
    } catch {
      setExportError(true);
    }
    setExporting(false);
  };

  const openLine = (line, filters = range) => onDrillDown?.({ category: line.categoryFilter, ...filters });

  return (
    <div className="budget-page">
      <div className="budget-toolbar">
        <div className="segmented" role="group" aria-label="Budget view">
          {VIEWS.map(v => (
            <button
              key={v.key}
              type="button"
              className="segmented__option"
              aria-pressed={view === v.key}
              onClick={() => update({ view: v.key === 'month' ? null : v.key })}
            >
              {v.label}
            </button>
          ))}
        </div>

        {view === 'month' && (
          <>
            <Stepper
              label="Month"
              value={monthLabel(month)}
              onPrev={() => update({ month: shiftMonth(month, -1) })}
              onNext={() => update({ month: shiftMonth(month, 1) })}
              nextDisabled={month >= currentKey}
              prevLabel="Previous month"
              nextLabel="Next month"
            />
            {month !== currentKey && (
              <button type="button" className="inlineButton" onClick={() => update({ month: currentKey })}>This month</button>
            )}
          </>
        )}

        {view === 'year' && (
          <Stepper
            label="Year"
            value={String(year)}
            onPrev={() => update({ year: String(year - 1) })}
            onNext={() => update({ year: String(year + 1) })}
            nextDisabled={year >= currentYear}
            prevLabel="Previous year"
            nextLabel="Next year"
          />
        )}

        {view === 'range' && (
          <div className="budget-range" role="group" aria-label="Months">
            <label>
              From
              <input type="month" value={from} max={currentKey} onChange={e => isMonthKey(e.target.value) && update({ from: e.target.value })} />
            </label>
            <label>
              To
              <input type="month" value={to} max={currentKey} onChange={e => isMonthKey(e.target.value) && update({ to: e.target.value })} />
            </label>
          </div>
        )}

        <label className="budget-toolbar__toggle">
          <input type="checkbox" checked={showEmpty} onChange={e => setShowEmpty(e.target.checked)} />
          Show categories with nothing spent
        </label>
        {parents.length > 0 && (
          <button type="button" className="inlineButton" onClick={exportCsv} disabled={exporting || loading}>
            {exporting ? 'Exporting…' : 'Export CSV'}
          </button>
        )}
      </div>
      {exportError && (
        <p className="errorText" role="alert">Couldn’t export the budget. Check the backend is running, then try again.</p>
      )}

      {parents.length === 0 ? (
        <p className="budget-muted">No categories yet. Add some in Settings → Categories to start budgeting.</p>
      ) : view === 'month' ? (
        <>
          {error && (
            <p className="errorText" role="alert">Couldn’t load this month’s spending. Check the backend is running, then try again.</p>
          )}
          <div className={loading ? 'budget-page__loading' : undefined} aria-busy={loading}>
            <BudgetSummary
              lines={lines}
              income={monthlyIncome}
              bucketBudgets={bucketBudgets}
              incomeFrom={pay?.month ?? null}
              onBucketBudgetChange={updateBucketBudget}
              monthName={monthLabel(month, { month: 'long' })}
            />
            <BudgetTable
              lines={lines}
              budgets={budgets}
              bucketBudgets={bucketBudgets}
              income={monthlyIncome}
              showEmpty={showEmpty}
              onBudgetChange={updateBudget}
              onBucketChange={handleBucketChange}
              onOpen={onDrillDown ? (line) => openLine(line) : undefined}
            />
            <WholeCategoryBudgets
              items={wholes}
              budgets={budgets}
              onBudgetChange={updateBudget}
              onOpen={onDrillDown ? (line) => openLine(line) : undefined}
            />
          </div>
        </>
      ) : (
        <BudgetPeriodTable
          categories={parents}
          budgets={budgets}
          months={periodMonths}
          currentKey={currentKey}
          fetchRangeActuals={fetchRangeActuals}
          showEmpty={showEmpty}
          onDrillDown={onDrillDown}
        />
      )}
    </div>
  );
}
