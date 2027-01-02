// src/features/ledger/components/LedgerFilters.jsx
import { useState, useEffect, useRef } from 'react';
import CategoryPicker from '../../../components/ui/CategoryPicker/CategoryPicker';
import { expenseApi } from '../../../api/client';
import {
  countActiveFilters, getDatePresets, getWholeYear, getYearRange, isFilterActive as isActive,
} from '../utils/ledgerFilters';
import '../../../styles/filters.css';

const formatShortDate = (iso) => {
  if (!iso) return '';
  const [y, mo, d] = iso.split('-').map(Number);
  return new Date(y, mo - 1, d).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
};

const formatAmount = (v) => `£${Number(v).toLocaleString('en-GB', { maximumFractionDigits: 2 })}`;

export default function LedgerFilters({ filters, onFilterChange, accountNameMap = {}, categories = [], holidays = [], actions = null }) {
  const [localSearch, setLocalSearch] = useState(filters.q || '');
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [years, setYears] = useState([]); // years with transactions, newest first
  const searchRef = useRef(null);

  // "/" jumps to the search box from anywhere on the page (unless you're already typing).
  useEffect(() => {
    const onKey = (e) => {
      if (e.key !== '/' || e.metaKey || e.ctrlKey || e.altKey) return;
      const el = document.activeElement;
      if (el && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName))) return;
      e.preventDefault();
      searchRef.current?.focus();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, []);

  // Loaded each time the drawer opens, so a year that has just been imported is listed.
  useEffect(() => {
    if (!drawerOpen) return undefined;
    let cancelled = false;
    expenseApi.getYears()
      .then(list => { if (!cancelled) setYears(list); })
      .catch(err => console.error('Failed loading transaction years', err));
    return () => { cancelled = true; };
  }, [drawerOpen]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setLocalSearch(filters.q || '');
  }, [filters.q]);

  useEffect(() => {
    if ((filters.q || '') === localSearch) return undefined;
    const delayDebounceFn = setTimeout(() => {
      onFilterChange('q', localSearch);
    }, 300);
    return () => clearTimeout(delayDebounceFn);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [localSearch, onFilterChange]);

  const handleChange = (e) => {
    const { name, value } = e.target;
    let processedValue = value;
    if (name === 'is_income') {
      if (value === 'true') processedValue = true;
      if (value === 'false') processedValue = false;
      if (value === '') processedValue = '';
    }
    onFilterChange(name, processedValue);
  };

  const resetFilters = () => {
    setLocalSearch('');
    onFilterChange('reset', null);
  };

  const clearSearch = () => {
    setLocalSearch('');
    onFilterChange('q', '');
  };

  const setDateRange = (start, end) => {
    onFilterChange('start_date', start);
    onFilterChange('end_date', end);
  };

  const presets = getDatePresets();
  const activePreset = presets.find(p => p.start === filters.start_date && p.end === filters.end_date);
  const activeYear = getWholeYear(filters.start_date, filters.end_date);
  // Keep the chosen year in the list even if it has no transactions (e.g. from a bookmark).
  const yearOptions = [...new Set([...years.map(String), activeYear])].filter(Boolean).sort().reverse();
  const activeCount = countActiveFilters(filters);
  const hasSearch = Boolean(filters.q);

  // ── Active-filter chips (always visible, even with the drawer closed) ──────
  const chips = [];
  if (isActive(filters, 'import_batch')) {
    chips.push({ key: 'import_batch', label: 'From statement import', clear: () => onFilterChange('import_batch', '') });
  }
  if (isActive(filters, 'suggested')) {
    chips.push({ key: 'suggested', label: 'Has a suggested category', clear: () => onFilterChange('suggested', '') });
  }
  if (isActive(filters, 'flagged')) {
    chips.push({ key: 'flagged', label: 'Worth checking', clear: () => onFilterChange('flagged', '') });
  }
  if (isActive(filters, 'unmatched_transfers')) {
    chips.push({ key: 'unmatched_transfers', label: 'Transfer missing its other side', clear: () => onFilterChange('unmatched_transfers', '') });
  }
  if (isActive(filters, 'is_income')) {
    chips.push({ key: 'is_income', label: `Type: ${String(filters.is_income) === 'true' ? 'Income' : 'Expense'}`, clear: () => onFilterChange('is_income', '') });
  }
  if (isActive(filters, 'account_id')) {
    chips.push({ key: 'account_id', label: `Account: ${accountNameMap[filters.account_id] || filters.account_id}`, clear: () => onFilterChange('account_id', '') });
  }
  if (isActive(filters, 'category')) {
    const cats = String(filters.category).split(',').filter(Boolean);
    cats.forEach(cat => chips.push({
      key: `category:${cat}`,
      label: `Category: ${cat}`,
      clear: () => onFilterChange('category', cats.filter(c => c !== cat).join(',')),
    }));
  }
  if (isActive(filters, 'holiday_id')) {
    const h = holidays.find(x => String(x.id) === String(filters.holiday_id));
    const name = filters.holiday_id === 'none' ? 'Unassigned' : (h ? `${h.flag || '✈️'} ${h.name}` : `#${filters.holiday_id}`);
    chips.push({ key: 'holiday_id', label: `Holiday: ${name}`, clear: () => onFilterChange('holiday_id', '') });
  }
  if (isActive(filters, 'start_date') || isActive(filters, 'end_date')) {
    let label;
    if (activePreset) label = activePreset.label;
    else if (activeYear) label = activeYear;
    else if (filters.start_date && filters.end_date) label = `${formatShortDate(filters.start_date)} – ${formatShortDate(filters.end_date)}`;
    else if (filters.start_date) label = `From ${formatShortDate(filters.start_date)}`;
    else label = `Until ${formatShortDate(filters.end_date)}`;
    chips.push({ key: 'date', label: `Date: ${label}`, clear: () => setDateRange('', '') });
  }
  if (isActive(filters, 'min_amount') || isActive(filters, 'max_amount')) {
    let label;
    if (filters.min_amount !== '' && filters.max_amount !== '') label = `${formatAmount(filters.min_amount)} – ${formatAmount(filters.max_amount)}`;
    else if (filters.min_amount !== '') label = `≥ ${formatAmount(filters.min_amount)}`;
    else label = `≤ ${formatAmount(filters.max_amount)}`;
    chips.push({
      key: 'amount',
      label: `Amount: ${label}`,
      clear: () => { onFilterChange('min_amount', ''); onFilterChange('max_amount', ''); },
    });
  }

  const amountRangeInvalid = filters.min_amount !== '' && filters.max_amount !== ''
    && Number(filters.min_amount) > Number(filters.max_amount);
  const dateRangeInvalid = filters.start_date && filters.end_date && filters.start_date > filters.end_date;

  return (
    <div className="ledger-filterbar">
      {/* Top bar: search + filter toggle */}
      <div className="ledger-filterbar__top">
        <div className="ledger-filterbar__search">
          <span className="ledger-filterbar__search-icon" aria-hidden="true">🔍</span>
          <input
            ref={searchRef}
            type="search"
            aria-label="Search transactions"
            aria-keyshortcuts="/"
            placeholder="Search description or notes…"
            value={localSearch}
            onChange={(e) => setLocalSearch(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Escape' && localSearch) { e.preventDefault(); clearSearch(); } }}
            className="ledger-filters__input ledger-filterbar__search-input"
          />
          {!localSearch && <kbd className="ledger-filterbar__kbd" aria-hidden="true">/</kbd>}
          {localSearch && (
            <button type="button" className="ledger-filterbar__search-clear" onClick={clearSearch} aria-label="Clear search">
              ×
            </button>
          )}
        </div>

        <button
          type="button"
          onClick={() => setDrawerOpen(!drawerOpen)}
          className={`inlineButton ledger-filterbar__toggle${drawerOpen ? ' ledger-filterbar__toggle--open' : ''}`}
          aria-expanded={drawerOpen}
          aria-controls="ledger-filter-drawer"
        >
          <span aria-hidden="true">⚙︎</span> {drawerOpen ? 'Hide Filters' : 'Filters'}
          {activeCount > 0 && (
            <span className="ledger-filterbar__badge" aria-label={`${activeCount} active`}>{activeCount}</span>
          )}
        </button>

        {actions && <div className="ledger-filterbar__actions">{actions}</div>}
      </div>

      {/* Active filter chips */}
      {(chips.length > 0 || hasSearch) && (
        <div className="ledger-filterbar__chips" aria-label="Active filters">
          {chips.map(chip => (
            <span key={chip.key} className="ledger-chip">
              {chip.label}
              <button type="button" className="ledger-chip__remove" onClick={chip.clear} aria-label={`Remove filter ${chip.label}`}>×</button>
            </span>
          ))}
          <button type="button" onClick={resetFilters} className="ledger-filterbar__clear-all">
            Clear all
          </button>
        </div>
      )}

      {/* Collapsible filter drawer */}
      {drawerOpen && (
        <div id="ledger-filter-drawer" className="ledger-filterbar__drawer">
          <div className="ledger-filterbar__presets" role="group" aria-label="Date range presets">
            <span className="ledger-filters__label" style={{ margin: 0 }}>Date range</span>
            {presets.map(p => (
              <button
                key={p.key}
                type="button"
                className={`ledger-preset${activePreset?.key === p.key ? ' ledger-preset--active' : ''}`}
                aria-pressed={activePreset?.key === p.key}
                onClick={() => (activePreset?.key === p.key ? setDateRange('', '') : setDateRange(p.start, p.end))}
              >
                {p.label}
              </button>
            ))}
            {yearOptions.length > 0 && (
              <select
                aria-label="Whole year"
                className={`ledger-preset${activeYear ? ' ledger-preset--active' : ''}`}
                value={activeYear}
                onChange={(e) => {
                  const { start, end } = e.target.value ? getYearRange(e.target.value) : { start: '', end: '' };
                  setDateRange(start, end);
                }}
              >
                <option value="">{activeYear ? 'Any year' : 'Year…'}</option>
                {yearOptions.map(y => <option key={y} value={y}>{y}</option>)}
              </select>
            )}
          </div>

          <div className="ledger-filters">
            <div className="ledger-filters__field">
              <label className="ledger-filters__label" htmlFor="filter_start_date">Start Date</label>
              <input id="filter_start_date" type="date" name="start_date" value={filters.start_date} max={filters.end_date || undefined} onChange={handleChange} className="ledger-filters__date" />
            </div>

            <div className="ledger-filters__field">
              <label className="ledger-filters__label" htmlFor="filter_end_date">End Date</label>
              <input id="filter_end_date" type="date" name="end_date" value={filters.end_date} min={filters.start_date || undefined} onChange={handleChange} className="ledger-filters__date" />
            </div>

            <div className="ledger-filters__field">
              <label className="ledger-filters__label" htmlFor="filter_is_income">Type</label>
              <select id="filter_is_income" name="is_income" value={String(filters.is_income)} onChange={handleChange} className="ledger-filters__select">
                <option value="">All Types</option>
                <option value="false">Expense</option>
                <option value="true">Income</option>
              </select>
            </div>

            <div className="ledger-filters__field">
              <label className="ledger-filters__label" htmlFor="filter_account_id">Account</label>
              <select id="filter_account_id" name="account_id" value={filters.account_id} onChange={handleChange} className="ledger-filters__select">
                <option value="">All Accounts</option>
                {Object.entries(accountNameMap).map(([id, name]) => (
                  <option key={id} value={id}>{name}</option>
                ))}
              </select>
            </div>

            <div className="ledger-filters__field ledger-filters__field--wide">
              <label className="ledger-filters__label" htmlFor="filter_category">Category</label>
              <CategoryPicker
                id="filter_category"
                multiple
                value={filters.category}
                onChange={(val) => onFilterChange('category', val)}
                categories={categories}
                valueType="name"
                includeDirect
                uncategorizedValue="Uncategorized"
                placeholder="All Categories"
              />
            </div>

            {holidays.length > 0 && (
              <div className="ledger-filters__field">
                <label className="ledger-filters__label" htmlFor="filter_holiday_id">Holiday / Trip</label>
                <select id="filter_holiday_id" name="holiday_id" value={filters.holiday_id || ''} onChange={handleChange} className="ledger-filters__select">
                  <option value="">All</option>
                  <option value="none">— Unassigned</option>
                  {holidays.map(h => (
                    <option key={h.id} value={h.id}>
                      {h.flag || '✈️'} {h.name}{h.destination ? ` · ${h.destination}` : ''}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div className="ledger-filters__field">
              <label className="ledger-filters__label" htmlFor="filter_min_amount">Min Amount (£)</label>
              <input id="filter_min_amount" type="number" name="min_amount" value={filters.min_amount} onChange={handleChange} className="ledger-filters__input" min="0" step="0.01" placeholder="0.00" />
            </div>

            <div className="ledger-filters__field">
              <label className="ledger-filters__label" htmlFor="filter_max_amount">Max Amount (£)</label>
              <input id="filter_max_amount" type="number" name="max_amount" value={filters.max_amount} onChange={handleChange} className="ledger-filters__input" min="0" step="0.01" placeholder="Any" />
            </div>
          </div>

          {(dateRangeInvalid || amountRangeInvalid) && (
            <p className="ledger-filterbar__warning" role="alert">
              {dateRangeInvalid && 'Start date is after end date, so nothing can match. '}
              {amountRangeInvalid && 'Min amount is greater than max amount, so nothing can match.'}
            </p>
          )}
        </div>
      )}
    </div>
  );
}
