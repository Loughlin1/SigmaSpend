// src/app/AppDataProvider.jsx
// Loads the data every page needs once, and shares it through AppDataContext.
import { useEffect, useMemo } from 'react';
import { AppDataContext } from './appData';
import useAccounts from '../features/bank-accounts/hooks/useAccounts';
import useCategories from '../features/categories/hooks/useCategories';
import useHolidays from '../features/holidays/hooks/useHolidays';

export default function AppDataProvider({ children }) {
  const {
    accounts, accountNameMap, loading: accountsLoading, error: accountsError, fetchAccounts,
  } = useAccounts();
  const {
    categories, loading: categoriesLoading, error: categoriesError, fetchCategories, createCategory, updateCategory, deleteCategory,
  } = useCategories();
  const {
    holidays, loading: holidaysLoading, error: holidaysError,
    fetchHolidays, createHoliday, updateHoliday, deleteHoliday,
  } = useHolidays(); // fetches on mount itself

  useEffect(() => {
    fetchAccounts();
    fetchCategories();
  }, [fetchAccounts, fetchCategories]);

  const value = useMemo(() => ({
    accounts, accountNameMap, accountsLoading, accountsError, fetchAccounts,
    categories, categoriesLoading, categoriesError, fetchCategories, createCategory, updateCategory, deleteCategory,
    holidays, holidaysLoading, holidaysError, fetchHolidays, createHoliday, updateHoliday, deleteHoliday,
  }), [
    accounts, accountNameMap, accountsLoading, accountsError, fetchAccounts,
    categories, categoriesLoading, categoriesError, fetchCategories, createCategory, updateCategory, deleteCategory,
    holidays, holidaysLoading, holidaysError, fetchHolidays, createHoliday, updateHoliday, deleteHoliday,
  ]);

  return <AppDataContext.Provider value={value}>{children}</AppDataContext.Provider>;
}
