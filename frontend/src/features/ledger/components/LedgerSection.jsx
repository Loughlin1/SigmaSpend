// src/features/ledger/components/LedgerSection.jsx
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router';
import LedgerFilters from './LedgerFilters';
import { countActiveFilters } from '../utils/ledgerFilters';
import { changePayload } from '../utils/ledgerFormat';
import LedgerTable from './LedgerTable/LedgerTable';
import TransactionPanel from './TransactionPanel';
import TransferCheck from './TransferCheck';
import { checksApi, expenseApi, rulesApi, transfersApi } from '../../../api/client';

// Custom Hooks
import useExpenses from '../hooks/useExpenses';
import useExpenseFilters from '../hooks/useExpenseFilters';
import useSuggestions from '../hooks/useSuggestions';
import useChecks from '../hooks/useChecks';
import useTransfers from '../hooks/useTransfers';
import { showsTransfers } from '../utils/transfers';
import { getCategoryDisplay } from '../../../utils/formatters';

export default function LedgerSection({
  accountNameMap,
  categories,
  holidays = [],
  triggerGlobalRefresh,
  className = '',
}) {

  // 1. Fully isolated features states
  const {
    expenses,
    loading: expensesLoading,
    error: expensesError,
    totalCount,
    totals,
    fetchExpenses,
  } = useExpenses();

  // Filters, sort, page and rows per page come from the URL query string. Other pages "drill down"
  // into the ledger simply by linking to /transactions?<filters>.
  // Changing any filter also resets the page to 1.
  const { filters, page, limit, handleFilterChange: updateFilter, setPage, setLimit } = useExpenseFilters();
  const { summary: suggestions, finding, reload: reloadSuggestions, find: findSuggestions } = useSuggestions();
  const { summary: checks, checking, reload: reloadChecks, run: runChecks } = useChecks();
  const { summary: transfers, reload: reloadTransfers } = useTransfers();
  // The transaction panel: which transaction, and whether we're viewing, editing or adding.
  // `snapshot` keeps a transaction showing if it drops off the current page (e.g. a new one).
  const [panel, setPanel] = useState(null); // { mode, id, snapshot, saved, from }

  // ?check=transfers shows the transfer check in place of the table. It's a step in the browser's
  // history, and keeps your filters for when you come back.
  const [searchParams, setSearchParams] = useSearchParams();
  const checkingTransfers = searchParams.get('check') === 'transfers';
  const [checkVersion, setCheckVersion] = useState(0);
  const showTransferCheck = (show) => setSearchParams((params) => {
    if (show) params.set('check', 'transfers');
    else params.delete('check');
    return params;
  });

  const hasActiveFilters = countActiveFilters(filters) > 0 || Boolean(filters.q);

  // 3. React automatically to filter and pagination page bounds changes
  const cleanParams = useMemo(() => Object.fromEntries(
    Object.entries(filters).filter(([, val]) => val !== '' && val !== null && val !== undefined)
  ), [filters]);

  useEffect(() => {
    fetchExpenses(cleanParams, page, limit);
  }, [fetchExpenses, cleanParams, page, limit]);

  // A page number from the URL (bookmark, or after deleting rows) can point past the end:
  // send it to the last page that exists rather than showing an empty table.
  useEffect(() => {
    if (expensesLoading || expensesError || totalCount === 0) return;
    const lastPage = Math.max(1, Math.ceil(totalCount / limit));
    if (page > lastPage) setPage(lastPage);
  }, [expensesLoading, expensesError, totalCount, limit, page, setPage]);

  const handleLocalRefresh = async () => {
    setCheckVersion(v => v + 1);
    await Promise.all([fetchExpenses(cleanParams, page, limit), reloadSuggestions(), reloadChecks(), reloadTransfers()]);
    await triggerGlobalRefresh(); 
  };

  const panelIndex = panel?.id != null ? expenses.findIndex(e => e.id === panel.id) : -1;
  const panelExpense = panelIndex >= 0 ? expenses[panelIndex] : panel?.snapshot ?? null;

  const openPanel = useCallback((expense, mode = 'view') => {
    setPanel({ mode, id: expense.id, snapshot: expense, saved: '' });
  }, []);
  // Open another transaction from inside the panel, remembering the first one so you can go
  // back to it and carry on stepping through the page.
  const openFromPanel = (expense) => {
    const from = panel?.from ?? panelExpense;
    openPanel(expense);
    if (from && from.id !== expense.id) setPanel(p => ({ ...p, from }));
  };
  const openById = async (id) => {
    try {
      openFromPanel(expenses.find(e => e.id === id) ?? await expenseApi.getById(id));
    } catch (err) {
      console.error('Failed opening linked transaction', err);
    }
  };
  const closePanel = () => setPanel(null);
  const stepPanel = (delta) => {
    const next = expenses[panelIndex + delta];
    if (next) openPanel(next);
  };

  const handlePanelSave = async (payload, { rule }) => {
    const saved = panel.mode === 'create'
      ? await expenseApi.create(payload)
      : await expenseApi.update(panel.id, payload);

    // The transaction is saved by now, so a failed rule is reported, not thrown.
    let message = panel.mode === 'create' ? 'Transaction added' : 'Changes saved';
    if (rule) {
      try {
        const created = await rulesApi.create(rule);
        const filed = created?.applied_count || 0;
        message += filed
          ? `. Rule added and ${filed} more transaction${filed === 1 ? '' : 's'} filed`
          : '. Rule added';
      } catch (err) {
        const detail = err?.response?.data?.detail;
        message += `, but the rule wasn’t created${typeof detail === 'string' ? `: ${detail}` : ''}`;
      }
    }

    await handleLocalRefresh();
    setPanel(p => ({ mode: 'view', id: saved.id, snapshot: saved, saved: message, from: p?.from }));
  };

  // Add a transaction to its suggested holiday from the view panel, without the edit form.
  // The panel may have moved on to another transaction by the time this finishes.
  const handlePanelAddHoliday = async (expense, holiday) => {
    const saved = await expenseApi.update(expense.id, changePayload(expense, { holiday_id: holiday.id }));
    await handleLocalRefresh();
    setPanel(p => (p?.id === expense.id && p.mode === 'view'
      ? { ...p, snapshot: saved, saved: `Added to ${holiday.name}` }
      : p));
  };

  const handleMoveCategory = async (expense, categoryId) => {
    const saved = await expenseApi.update(expense.id, changePayload(expense, { category_id: categoryId }));
    await handleLocalRefresh();
    setPanel(p => (p?.id === expense.id && p.mode === 'view'
      ? { ...p, snapshot: saved, saved: `Moved to ${getCategoryDisplay(categoryId, categories).name}` }
      : p));
  };

  const handleFileTransfer = async (fileId, categoryId) => {
    const openId = panel.id;
    await expenseApi.bulkClassify([fileId], categoryId);
    // Filing it can drop it off a filtered page, so keep an up-to-date copy in the panel.
    const saved = fileId === openId ? await expenseApi.getById(fileId) : null;
    await handleLocalRefresh();
    if (saved) setPanel(p => (p?.id === openId && p.mode === 'view' ? { ...p, snapshot: saved } : p));
  };

  const handleAnswerFlag = async (flag, fine) => {
    await (fine ? checksApi.dismiss : checksApi.reopen)([flag.id]);
    await Promise.all([fetchExpenses(cleanParams, page, limit), reloadChecks()]);
  };

  // The bars count everything waiting, so showing just those clears the other filters.
  const toggleOnly = (key) => {
    if (!filters[key]) updateFilter('reset', null);
    updateFilter(key, filters[key] ? '' : 'true');
  };

  const handlePanelDelete = async (id) => {
    await expenseApi.delete(id);
    await handleLocalRefresh();
    setPanel(null);
  };

  const toolbarActions = (
    <>
      <button
        type="button"
        onClick={handleLocalRefresh}
        className="inlineButton ledger-toolbar__icon-btn"
        disabled={expensesLoading}
        title="Refresh transactions"
        aria-label="Refresh transactions"
      >
        <span aria-hidden="true" className={expensesLoading ? 'ledger-toolbar__spin' : undefined}>↻</span>
      </button>
      <button
        type="button"
        onClick={() => setPanel({ mode: 'create', id: null, snapshot: null, saved: '' })}
        className="button ledger-toolbar__add"
        aria-haspopup="dialog"
      >
        + Add transaction
      </button>
    </>
  );

  return (
    <section className={`sectionCard ledger-page ${className}`} aria-label="Transactions">
      {checkingTransfers ? (
        <TransferCheck
          version={checkVersion}
          onOpen={openById}
          onFile={async (ids, categoryId) => {
            await expenseApi.bulkClassify(ids, categoryId);
            await handleLocalRefresh();
          }}
          onLink={async (outId, inId) => {
            await transfersApi.link(outId, inId);
            await handleLocalRefresh();
          }}
          onClose={() => showTransferCheck(false)}
        />
      ) : (<>
      <LedgerFilters
        filters={filters}
        onFilterChange={updateFilter}
        accountNameMap={accountNameMap}
        categories={categories}
        holidays={holidays}
        actions={toolbarActions}
      />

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
          // Refresh once, on the current page, so rows don't shift under a quick second click.
          await expenseApi.update(payload.id, payload);
          await handleLocalRefresh();
        }}
        onDelete={async (id) => {
          await expenseApi.delete(id);
          await handleLocalRefresh();
        }}
        onBulkUpdateSuccess={handleLocalRefresh}
        onRowClick={openPanel}
        onEditRow={(expense) => openPanel(expense, 'edit')}
        suggestions={suggestions}
        findingSuggestions={finding}
        onFindSuggestions={async () => {
          const found = await findSuggestions();
          await fetchExpenses(cleanParams, page, limit);
          return found;
        }}
        showingSuggested={filters.suggested === 'true'}
        onToggleSuggested={() => toggleOnly('suggested')}
        checks={checks}
        checking={checking}
        onRunChecks={async () => {
          const result = await runChecks();
          await fetchExpenses(cleanParams, page, limit);
          return result;
        }}
        showingFlagged={filters.flagged === 'true'}
        onToggleFlagged={() => toggleOnly('flagged')}
        transfers={transfers}
        viewingTransfers={showsTransfers(filters.category)}
        showingUnmatched={filters.unmatched_transfers === 'true'}
        onToggleUnmatched={() => toggleOnly('unmatched_transfers')}
        onCheckTransfers={() => showTransferCheck(true)}
        page={page}
        limit={limit}
        totalCount={totalCount}
        totals={totals}
        onPageChange={setPage}
        onLimitChange={setLimit}
      />
      </>)}

      {panel && (panel.mode === 'create' || panelExpense) && (
        <TransactionPanel
          key={`${panel.mode}-${panel.id ?? 'new'}`}
          mode={panel.mode}
          expense={panelExpense}
          categories={categories}
          accountNameMap={accountNameMap}
          holidays={holidays}
          position={panel.mode === 'view' && panelIndex >= 0 && !checkingTransfers ? { index: panelIndex, total: expenses.length } : null}
          onPrev={panelIndex > 0 && !checkingTransfers ? () => stepPanel(-1) : undefined}
          onNext={panelIndex >= 0 && !checkingTransfers && panelIndex < expenses.length - 1 ? () => stepPanel(1) : undefined}
          onEdit={({ withRule = false } = {}) => setPanel(p => ({ ...p, mode: 'edit', saved: '', withRule }))}
          onCancelEdit={() => setPanel(p => ({ ...p, mode: 'view' }))}
          onClose={closePanel}
          onSave={handlePanelSave}
          onAddHoliday={handlePanelAddHoliday}
          onDelete={handlePanelDelete}
          onAnswerFlag={handleAnswerFlag}
          onMoveCategory={handleMoveCategory}
          onFileTransfer={handleFileTransfer}
          savedMessage={panel.saved}
          startWithRule={!!panel.withRule}
          onOpenTransaction={openFromPanel}
          back={panel.from ? { label: panel.from.description, onClick: () => openById(panel.from.id) } : null}
          onOpenLinked={openById}
          onSeeAll={(term) => {
            setPanel(null);
            if (checkingTransfers) {
              setSearchParams({ q: term });
              return;
            }
            updateFilter('reset', null);
            updateFilter('q', term);
          }}
        />
      )}
    </section>
  );
}