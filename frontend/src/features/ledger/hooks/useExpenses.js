// src/features/ledger/hooks/useExpenses.js
import { useState, useCallback, useRef } from 'react';
import { expenseApi } from '../../../api/client';

export default function useExpenses() {
  const [expenses, setExpenses] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  
  // Pagination States
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(25);
  const [totalCount, setTotalCount] = useState(0); 
  // Money in/out across every row matching the filters (from the API), not just this page.
  const [totals, setTotals] = useState(null);

  // Each fetch gets a sequence number so a slow, older response (e.g. from an earlier
  // keystroke in the search box) can never overwrite the results of a newer one.
  const requestSeq = useRef(0);

  const fetchExpenses = useCallback(async (filters = {}, currentPage = page, currentLimit = limit) => {
    const seq = ++requestSeq.current;
    const isStale = () => seq !== requestSeq.current;
    setLoading(true);
    try {
      const cleanFilters = Object.fromEntries(
        Object.entries(filters).filter(([, value]) => value !== '' && value !== null && value !== undefined)
      );

      // Pass pagination parameters to the API client
      const response = await expenseApi.getAll({ 
        limit: currentLimit,
        skip: (currentPage - 1) * currentLimit, // common pattern for FastAPI/SQLAlchemy offset
        page: currentPage,                     // fallback if your client expects page directly
        ...cleanFilters 
      });

      if (isStale()) return;
      const envelope = response?.items ? response : response?.data;

      if (envelope && Array.isArray(envelope.items)) {
        setExpenses(envelope.items);
        setTotalCount(envelope.total_count || 0);
        setTotals(
          envelope.total_income != null || envelope.total_expenses != null
            ? { income: Number(envelope.total_income) || 0, expenses: Number(envelope.total_expenses) || 0 }
            : null,
        );
      } else {
        // Safe structural fallback if the network payload lands unexpectedly
        setExpenses([]);
        setTotalCount(0);
        setTotals(null);
        console.warn("[SigmaSpend UI] API returned unexpected non-envelope structural data format:", response);
      }
      setError(null);
    } catch (err) {
      if (isStale()) return;
      console.error('Failed fetching ledger data', err);
      setError(err);
    } finally {
      if (!isStale()) setLoading(false);
    }
  }, [page, limit]);

  const changePage = useCallback((newPage, activeFilters = {}) => {
    setPage(newPage);
    fetchExpenses(activeFilters, newPage, limit);
  }, [fetchExpenses, limit]);

  const changeLimit = useCallback((newLimit, activeFilters = {}) => {
    setLimit(newLimit);
    setPage(1); // Reset to page 1 on limit change
    fetchExpenses(activeFilters, 1, newLimit);
  }, [fetchExpenses]);

  const createExpense = useCallback(async (payload, activeFilters = {}) => {
    try {
      await expenseApi.create(payload);
      await fetchExpenses(activeFilters);
    } catch (err) {
      console.error('Failed creating record', err);
      throw err;
    }
  }, [fetchExpenses]);

  const updateExpense = useCallback(async (id, payload, activeFilters = {}) => {
    try {
      await expenseApi.update(id, payload);
      await fetchExpenses(activeFilters);
    } catch (err) {
      console.error('Failed updating record', err);
      throw err;
    }
  }, [fetchExpenses]);

  const deleteExpense = useCallback(async (id, activeFilters = {}) => {
    try {
      await expenseApi.delete(id);
      await fetchExpenses(activeFilters);
    } catch (err) {
      console.error('Failed deleting record', err);
      throw err;
    }
  }, [fetchExpenses]);

  return {
    expenses,
    loading,
    error,
    page,
    limit,
    totalCount,
    totals,
    changePage,
    changeLimit,
    setPage,
    setLimit,
    fetchExpenses,
    createExpense,
    updateExpense,
    deleteExpense,
    setExpenses,
  };
}