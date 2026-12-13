// src/pages/SettingsPage.jsx
// Settings is a set of tabs, each at its own URL (/settings/accounts, /settings/rules…).
import { NavLink, Outlet } from 'react-router';
import PageHeader from '../components/PageHeader';
import BankAccountList from '../features/bank-accounts/components/BankAccountList/BankAccountList';
import CategoryManager from '../features/categories/components/CategoryManager';
import AutomationSection from '../features/automation/components/AutomationSection';
import BackupSection from '../features/backup/components/BackupSection';
import LogsSection from '../features/logs-viewer/components/LogsSection';
import { useAppData } from '../app/appData';

const TABS = [
  { to: 'accounts', label: 'Accounts' },
  { to: 'categories', label: 'Categories' },
  { to: 'rules', label: 'Rules' },
  { to: 'backup', label: 'Backup' },
  { to: 'logs', label: 'Logs' },
];

export default function SettingsPage() {
  return (
    <>
      <PageHeader title="Settings" description="Accounts, categories, automation rules, backups and logs." />
      <nav className="settings-tabs" aria-label="Settings sections">
        {TABS.map(tab => (
          <NavLink
            key={tab.to}
            to={tab.to}
            className={({ isActive }) => `settings-tabs__tab${isActive ? ' settings-tabs__tab--active' : ''}`}
          >
            {tab.label}
          </NavLink>
        ))}
      </nav>
      <Outlet />
    </>
  );
}

export function AccountsSettings() {
  const { accounts, accountsLoading, accountsError, fetchAccounts } = useAppData();
  return (
    <BankAccountList
      accounts={accounts}
      loading={accountsLoading}
      error={accountsError}
      onAccountUpdated={fetchAccounts}
      onAccountCreated={fetchAccounts}
      defaultCollapsed={false}
    />
  );
}

export function CategoriesSettings() {
  const { categories, categoriesLoading, categoriesError, createCategory } = useAppData();
  return (
    <CategoryManager
      categories={categories}
      onCreateCategory={createCategory}
      loading={categoriesLoading}
      error={categoriesError}
      defaultCollapsed={false}
    />
  );
}

export function RulesSettings() {
  const { categories } = useAppData();
  return <AutomationSection categories={categories} defaultCollapsed={false} />;
}

export function BackupSettings() {
  return <BackupSection defaultCollapsed={false} />;
}

export function LogsSettings() {
  return <LogsSection defaultCollapsed={false} />;
}
