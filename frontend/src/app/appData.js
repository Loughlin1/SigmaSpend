// src/app/appData.js
// Data shared by every page: accounts, categories and holidays.
import { createContext, useContext } from 'react';

export const AppDataContext = createContext(null);

export function useAppData() {
  const ctx = useContext(AppDataContext);
  if (!ctx) throw new Error('useAppData must be used inside <AppDataProvider>');
  return ctx;
}
