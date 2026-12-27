// src/features/dashboard/components/Dashboard.jsx
// The Overview dashboard: a month at a glance. The month is kept in the URL (?month=YYYY-MM);
// with none, it shows the current month, or the latest month with data if this one is empty.
import { useCallback, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router';
import { transactionsUrl } from '../../../app/navigation';
import { getCategoryDisplay } from '../../../utils/formatters';
import useDashboard from '../hooks/useDashboard';
import {
  EMPTY_TOTALS, budgetProgress, isMonthKey, monthBounds, monthLabel, monthWindow,
  monthlyTotals, pickDefaultMonth, shiftMonth, toMonthKey, topCategories,
} from '../utils/dashboard';
import DashCard from './DashCard';
import StatTiles from './StatTiles';
import SpendingTrend from './SpendingTrend';
import TopCategories from './TopCategories';
import BudgetWatch from './BudgetWatch';
import RecentTransactions from './RecentTransactions';
import SpendingExportDialog from './SpendingExportDialog';
import '../../../styles/dashboard.css';

export default function Dashboard({ categories = [], accountNameMap = {}, refreshKey = 0, today }) {
  const currentKey = toMonthKey(today ?? new Date());
  const [searchParams, setSearchParams] = useSearchParams();
  const [exporting, setExporting] = useState(false);
  const param = searchParams.get('month');
  const chosen = isMonthKey(param) && param <= currentKey ? param : null;

  // The trend shows the 12 months to now, unless the chosen month is older than that.
  const windowEnd = chosen && chosen < shiftMonth(currentKey, -11) ? chosen : currentKey;
  const { loading, data } = useDashboard(windowEnd, refreshKey);

  const rows = useMemo(() => data?.summaryRows ?? [], [data]);
  const totals = useMemo(() => monthlyTotals(rows), [rows]);
  const month = chosen ?? (data ? pickDefaultMonth(totals, currentKey) : currentKey);
  const fellBack = !chosen && data && month !== currentKey;

  const prevKey = shiftMonth(month, -1);
  const range = monthBounds(month);
  const monthName = monthLabel(month);
  const prevName = monthLabel(prevKey, { month: 'long' });

  const breakdown = useMemo(() => topCategories(rows, month), [rows, month]);
  const budgets = useMemo(
    () => budgetProgress(data?.budgets, categories, rows, month),
    [data, categories, rows, month],
  );

  const iconFor = useCallback((name) => {
    const cat = categories.find(c => c.name === name);
    return cat ? getCategoryDisplay(cat.id, categories).icon : '❓';
  }, [categories]);

  const selectMonth = useCallback((key) => {
    if (!isMonthKey(key)) return;
    const next = new URLSearchParams(searchParams);
    next.set('month', key);
    setSearchParams(next, { replace: true, preventScrollReset: true });
  }, [searchParams, setSearchParams]);

  return (
    <div className={`dashboard${loading ? ' dashboard--loading' : ''}`} aria-busy={loading}>
      <div className="dashboard__toolbar">
        <div className="month-switcher" role="group" aria-label="Month">
          <button type="button" className="month-switcher__step" onClick={() => selectMonth(prevKey)} aria-label="Previous month">‹</button>
          <h2 className="month-switcher__label" aria-live="polite">{monthName}</h2>
          <button
            type="button"
            className="month-switcher__step"
            onClick={() => selectMonth(shiftMonth(month, 1))}
            disabled={month >= currentKey}
            aria-label="Next month"
          >›</button>
          {month !== currentKey && (
            <button type="button" className="inlineButton month-switcher__today" onClick={() => selectMonth(currentKey)}>
              This month
            </button>
          )}
        </div>
        {fellBack && (
          <p className="dashboard__note">
            Nothing recorded for {monthLabel(currentKey, { month: 'long' })} yet, so this is the latest month with transactions.
          </p>
        )}
        {data?.summaryError && (
          <p className="dashboard__note dashboard__note--error" role="alert">
            Couldn’t load your figures. Check the backend is running, then reload.
          </p>
        )}
        {data && (
          <button type="button" className="inlineButton dashboard__export" onClick={() => setExporting(true)}>
            Export summary
          </button>
        )}
      </div>

      {!data ? (
        <p className="dash-empty">Loading your overview…</p>
      ) : (
        <>
          <StatTiles
            totals={totals[month] ?? EMPTY_TOTALS}
            previous={totals[prevKey] ?? EMPTY_TOTALS}
            previousLabel={prevName}
            range={range}
            month={month}
            uncategorisedCount={data.uncategorisedCount}
          />

          <div className="dashboard-grid">
            <DashCard
              className="dashboard-grid__wide"
              title="Spending by month"
              subtitle="Last 12 months. Click a bar to see that month."
            >
              <SpendingTrend months={monthWindow(windowEnd)} totals={totals} selected={month} onSelect={selectMonth} />
            </DashCard>

            <DashCard
              className="dashboard-grid__narrow"
              title="Where it went"
              subtitle={monthName}
              linkTo={transactionsUrl({ ...range, is_income: false })}
              linkLabel="All spending"
            >
              <TopCategories breakdown={breakdown} range={range} monthName={monthName} iconFor={iconFor} />
            </DashCard>

            <DashCard className="dashboard-grid__half" title="Budgets" subtitle={monthName} linkTo="/budget" linkLabel="Budget page">
              <BudgetWatch items={budgets} />
            </DashCard>

            <DashCard className="dashboard-grid__half" title="Latest transactions" linkTo="/transactions" linkLabel="All transactions">
              <RecentTransactions
                items={data.recent}
                error={data.recentError}
                categories={categories}
                accountNameMap={accountNameMap}
              />
            </DashCard>
          </div>
        </>
      )}

      {exporting && <SpendingExportDialog month={month} currentKey={currentKey} onClose={() => setExporting(false)} />}
    </div>
  );
}
