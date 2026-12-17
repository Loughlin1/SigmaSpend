// src/features/ledger/hooks/useExpenseFilters.js
//
// Ledger filters, sort order and page live in the URL query string
// (e.g. /transactions?holiday_id=3&start_date=2026-01-01&page=2), so a filtered view
// survives a refresh, can be bookmarked, and other pages can link straight to it.
import { useCallback, useEffect, useMemo, useRef } from 'react';
import { useSearchParams } from 'react-router';

export const INITIAL_FILTERS = {
  category: '',
  account_id: '',
  is_income: '',
  holiday_id: '',
  start_date: '',
  end_date: '',
  q: '',
  min_amount: '',
  max_amount: '',
  import_batch: '',
  sort_date: 'desc',
};

const FILTER_KEYS = Object.keys(INITIAL_FILTERS);

/** Read the filters from URL params, ignoring unknown keys and invalid values. */
export function parseFilters(params) {
  const filters = { ...INITIAL_FILTERS };
  FILTER_KEYS.forEach((key) => {
    const raw = params.get(key);
    if (raw !== null) filters[key] = raw;
  });
  if (filters.is_income === 'true') filters.is_income = true;
  else if (filters.is_income === 'false') filters.is_income = false;
  else filters.is_income = '';
  if (filters.sort_date !== 'asc') filters.sort_date = 'desc';
  return filters;
}

function parsePage(params) {
  const n = parseInt(params.get('page'), 10);
  return Number.isFinite(n) && n > 1 ? n : 1;
}

/** Build a URL query string for the ledger from a filters object (defaults are omitted). */
export function buildLedgerSearch(filters = {}) {
  const params = new URLSearchParams();
  Object.entries(filters).forEach(([key, value]) => {
    if (!FILTER_KEYS.includes(key)) return;
    if (value === '' || value === null || value === undefined) return;
    if (String(value) === String(INITIAL_FILTERS[key])) return;
    params.set(key, String(value));
  });
  const search = params.toString();
  return search ? `?${search}` : '';
}

export default function useExpenseFilters() {
  const [searchParams, setSearchParams] = useSearchParams();

  const filters = useMemo(() => parseFilters(searchParams), [searchParams]);
  const page = useMemo(() => parsePage(searchParams), [searchParams]);

  // react-router does not queue several setSearchParams calls made in the same tick
  // (e.g. a date preset setting start_date then end_date), so each update builds on the
  // params produced by the previous one rather than on the last render's params.
  const latestParams = useRef(searchParams);
  useEffect(() => { latestParams.current = searchParams; }, [searchParams]);

  const updateParams = useCallback((mutate) => {
    const next = new URLSearchParams(latestParams.current);
    mutate(next);
    latestParams.current = next;
    // replace: filter tweaks shouldn't each add a Back-button step.
    // preventScrollReset: stay where you are on the page while filtering or paging.
    setSearchParams(next, { replace: true, preventScrollReset: true });
  }, [setSearchParams]);

  const handleFilterChange = useCallback((key, value) => {
    updateParams((params) => {
      if (key === 'reset') {
        FILTER_KEYS.forEach(k => params.delete(k));
      } else if (FILTER_KEYS.includes(key)) {
        const str = value === null || value === undefined ? '' : String(value);
        if (str === '' || str === String(INITIAL_FILTERS[key])) params.delete(key);
        else params.set(key, str);
      }
      // Any change to the filters (or sort) starts again from page 1; otherwise narrowing
      // the results while on, say, page 5 lands on an empty page.
      params.delete('page');
    });
  }, [updateParams]);

  const setPage = useCallback((newPage) => {
    updateParams((params) => {
      if (newPage > 1) params.set('page', String(newPage));
      else params.delete('page');
    });
  }, [updateParams]);

  return {
    filters,
    page,
    handleFilterChange,
    setPage,
  };
}
