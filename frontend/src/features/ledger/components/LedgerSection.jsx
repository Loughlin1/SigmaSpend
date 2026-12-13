// src/features/ledger/components/LedgerSection.jsx
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import LedgerFilters from './LedgerFilters';
import { countActiveFilters } from '../utils/ledgerFilters';
import ExpenseForm from './ExpenseForm';
import LedgerTable from './LedgerTable/LedgerTable';
import ExpenseDetailSidebar from './ExpenseDetailSidebar';

// Custom Hooks
import useExpenses from '../hooks/useExpenses';
import useExpenseFilters from '../hooks/useExpenseFilters';
import useExpenseForm from '../hooks/useExpenseForm';

export default function LedgerSection({
  accountNameMap,
  categories,
  holidays = [],
  triggerGlobalRefresh,
  createRuleFromTransaction,
  focusRequest,
  className = '',
}) {

  const [isCollapsed, setIsCollapsed] = useState(false);
  const sectionRef = useRef(null);

  // 1. Fully isolated features states
  const { 
    expenses, 
    loading: expensesLoading, 
    error: expensesError, 
    page, 
    limit, 
    totalCount,
    setPage,
    setLimit,
    fetchExpenses,
    createExpense,
    updateExpense,
    deleteExpense
  } = useExpenses();

  const { filters, handleFilterChange } = useExpenseFilters();
  const [sidebarExpense, setSidebarExpense] = useState(null);

  // Any change to the filters starts again from page 1; otherwise narrowing the results
  // while on, say, page 5 lands on an empty page. Sort order counts too.
  const updateFilter = useCallback((key, value) => {
    handleFilterChange(key, value);
    setPage(1);
  }, [handleFilterChange, setPage]);

  const hasActiveFilters = countActiveFilters(filters) > 0 || Boolean(filters.q);

  // 2. Consume form lifecycle here instead of pulling from App.jsx
  const {
    showExpenseForm,
    closeExpenseForm,
    handleActionChange,
  } = useExpenseForm();

  // 3. React automatically to filter and pagination page bounds changes
  const cleanParams = useMemo(() => Object.fromEntries(
    Object.entries(filters).filter(([, val]) => val !== '' && val !== null && val !== undefined)
  ), [filters]);

  useEffect(() => {
    fetchExpenses(cleanParams, page, limit);
  }, [fetchExpenses, cleanParams, page, limit]);

  // 4. Jump here and apply filters when requested by a sibling section (e.g. Holiday Summaries,
  // Financial Summaries, Budget Planner "drill down" into the underlying transactions)
  useEffect(() => {
    if (!focusRequest) return;
    Object.entries(focusRequest.filters || {}).forEach(([key, value]) => {
      updateFilter(key, value);
    });
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setIsCollapsed(false);
    sectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focusRequest]);

  const handleLocalRefresh = async () => {
    await fetchExpenses(cleanParams, page, limit);
    await triggerGlobalRefresh(); 
  };

  return (
    <section ref={sectionRef} className={`sectionCard ${className}`}>
      <div className="account-list__header" onClick={() => setIsCollapsed(!isCollapsed)} style={{ cursor: 'pointer' }}>
        <h3 style={{ margin: 0 }}>Transaction Ledger</h3>
        <button className="collapse-button">{isCollapsed ? '▸' : '▾'}</button>
      </div>

      {!isCollapsed && (
        <>
          <div style={{ marginTop: '1rem' }}>
            <div className="actionsRow" style={{ marginBottom: '0.75rem' }}>
              <button
                type="button"
                onClick={handleLocalRefresh}
                className="inlineButton"
                disabled={expensesLoading}
                title="Refresh transactions"
              >
                {expensesLoading ? '...' : '↻ Refresh'}
              </button>
              <button
                type="button"
                onClick={() => showExpenseForm ? closeExpenseForm() : handleActionChange('add_manual')}
                className="inlineButton"
                title={showExpenseForm ? 'Close form' : 'Add manual transaction'}
                style={{ fontSize: '1.1rem', lineHeight: 1, padding: '0.3rem 0.65rem' }}
              >
                {showExpenseForm ? '✕' : '+'}
              </button>
            </div>

            <LedgerFilters
              filters={filters}
              onFilterChange={updateFilter}
              accountNameMap={accountNameMap}
              categories={categories}
              holidays={holidays}
            />
          </div>

          {showExpenseForm && (
            <div className="formPanel">
              <ExpenseForm
                categories={categories}
                accountNameMap={accountNameMap}
                initialData={null}
                onExpenseAdded={async (data) => {
                  const allCats = categories.flatMap(c => [c, ...(c.subcategories || [])]);
                  const matched = allCats.find(c => c.name === data.category);
                  const payload = { ...data, category_id: matched?.id ?? null };
                  delete payload.category;
                  await createExpense(payload, cleanParams);
                  await handleLocalRefresh();
                  closeExpenseForm();
                }}
                onCancel={closeExpenseForm}
              />
            </div>
          )}

          {expensesError && <p className="errorText">Error loading ledger data: {expensesError.message}</p>}

          {/* The table stays mounted while refreshing (it dims instead), so selection,
              density and scroll position survive a filter change or refresh. */}
          <LedgerTable
              expenses={expenses}
              loading={expensesLoading}
              hasActiveFilters={hasActiveFilters}
              onClearFilters={() => updateFilter('reset', null)}
              sortDate={filters.sort_date}
              onSortDateChange={(dir) => updateFilter('sort_date', dir)}
              accountNameMap={accountNameMap}
              categories={categories}
              holidays={holidays}
              onExpenseSaved={async (payload) => {
                await updateExpense(payload.id, payload, cleanParams);
                await handleLocalRefresh();
              }}
              onDelete={async (id) => {
                await deleteExpense(id, cleanParams);
                await handleLocalRefresh();
              }}
              onCreateRuleFromTransaction={createRuleFromTransaction}
              onBulkUpdateSuccess={handleLocalRefresh}
              onRowClick={(expense) => setSidebarExpense(expense)}
              page={page}
              limit={limit}
              totalCount={totalCount}
              onPageChange={setPage}
              onLimitChange={(newLimit) => { setLimit(newLimit); setPage(1); }}
            />

          {sidebarExpense && (
            <ExpenseDetailSidebar
              expense={sidebarExpense}
              accountNameMap={accountNameMap}
              holidays={holidays}
              onClose={() => setSidebarExpense(null)}
              onUpdated={() => {
                handleLocalRefresh();
                setSidebarExpense(null);
              }}
            />
          )}
        </>
      )}
    </section>
  );
}