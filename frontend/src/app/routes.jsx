// src/app/routes.jsx
import { Navigate } from 'react-router';
import AppLayout from './AppLayout';
import OverviewPage from '../pages/OverviewPage';
import TransactionsPage from '../pages/TransactionsPage';
import BudgetPage from '../pages/BudgetPage';
import HolidaysPage from '../pages/HolidaysPage';
import PurchaseCheckPage from '../pages/PurchaseCheckPage';
import PayPage from '../pages/PayPage';
import TaxPage from '../pages/TaxPage';
import InvestmentsPage from '../pages/InvestmentsPage';
import PropertyPage from '../pages/PropertyPage';
import SettingsPage, {
  AccountsSettings, CategoriesSettings, RulesSettings, BackupSettings, LogsSettings,
} from '../pages/SettingsPage';

export const routes = [
  {
    element: <AppLayout />,
    children: [
      { index: true, element: <OverviewPage /> },
      { path: 'transactions', element: <TransactionsPage /> },
      { path: 'budget', element: <BudgetPage /> },
      { path: 'holidays', element: <HolidaysPage /> },
      { path: 'purchase-check', element: <PurchaseCheckPage /> },
      { path: 'pay', element: <PayPage /> },
      { path: 'tax', element: <TaxPage /> },
      { path: 'investments', element: <InvestmentsPage /> },
      { path: 'property', element: <PropertyPage /> },
      {
        path: 'settings',
        element: <SettingsPage />,
        children: [
          { index: true, element: <Navigate to="accounts" replace /> },
          { path: 'accounts', element: <AccountsSettings /> },
          { path: 'categories', element: <CategoriesSettings /> },
          { path: 'rules', element: <RulesSettings /> },
          { path: 'backup', element: <BackupSettings /> },
          { path: 'logs', element: <LogsSettings /> },
          { path: '*', element: <Navigate to="/settings/accounts" replace /> },
        ],
      },
      { path: '*', element: <Navigate to="/" replace /> },
    ],
  },
];
