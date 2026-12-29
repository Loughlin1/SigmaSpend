import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent, act } from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { routes } from './routes';
import { AppDataContext } from './appData';

// Stub the heavy feature sections: these tests are about pages, navigation and the
// wiring between pages, not about the sections themselves.
vi.mock('../features/analytics/components/AnalyticsSection', () => ({
  default: ({ onDrillDown }) => (
    <button type="button" onClick={() => onDrillDown({ category: 'Food', start_date: '2026-01-01' })}>
      Drill into Food
    </button>
  ),
}));
vi.mock('../features/dashboard/components/Dashboard', () => ({ default: () => <div>Dashboard</div> }));
vi.mock('../features/ledger/components/LedgerSection', () => ({
  default: () => <div data-testid="ledger">Ledger</div>,
}));
vi.mock('../features/holidays/components/Trips', () => ({
  default: ({ onOpenTransactions, adding }) => (
    <>
      <button type="button" onClick={() => onOpenTransactions({ holiday_id: '3' })}>View trip transactions</button>
      {adding && <div>Adding a trip</div>}
    </>
  ),
}));
vi.mock('../features/investments/components/InvestmentsOverview', () => ({
  default: ({ adding }) => <div>Investments section{adding && ' (adding balances)'}</div>,
}));
vi.mock('../features/tax/components/TaxOverview', () => ({ default: () => <div>Tax section</div> }));
vi.mock('../features/property/components/PropertyPlanner', () => ({ default: () => <div>Property section</div> }));
vi.mock('../features/budget/components/BudgetSection', () => ({ default: () => <div>Budget section</div> }));
vi.mock('../features/bank-accounts/components/BankAccountList/BankAccountList', () => ({ default: () => <div>Accounts section</div> }));
vi.mock('../features/categories/components/CategoryManager', () => ({ default: () => <div>Categories section</div> }));
vi.mock('../features/automation/components/AutomationSection', () => ({ default: () => <div>Rules section</div> }));
vi.mock('../features/backup/components/BackupSection', () => ({ default: () => <div>Backup section</div> }));
vi.mock('../features/logs-viewer/components/LogsSection', () => ({ default: () => <div>Logs section</div> }));
vi.mock('../components/ImportStatementDialog', () => ({
  default: ({ isOpen, onClose }) => (isOpen ? (
    <div role="dialog" aria-label="Import dialog">
      <button type="button" onClick={onClose}>Close import</button>
    </div>
  ) : null),
}));
vi.mock('../features/automation/hooks/useRules', () => ({
  default: () => ({ createRuleFromTransaction: vi.fn() }),
}));

const appData = {
  accounts: [], accountNameMap: {}, categories: [], holidays: [],
  fetchAccounts: vi.fn(), fetchCategories: vi.fn(), fetchHolidays: vi.fn(),
  createCategory: vi.fn(), createHoliday: vi.fn(), updateHoliday: vi.fn(), deleteHoliday: vi.fn(),
};

function renderAt(path) {
  const router = createMemoryRouter(routes, { initialEntries: [path] });
  render(
    <AppDataContext.Provider value={appData}>
      <RouterProvider router={router} />
    </AppDataContext.Provider>,
  );
  return router;
}

describe('app routes', () => {
  it('renders the Overview page at / with the sidebar navigation', () => {
    renderAt('/');
    expect(screen.getByRole('heading', { level: 1, name: 'Overview' })).toBeInTheDocument();
    const nav = screen.getByRole('navigation', { name: 'Main' });
    ['Overview', 'Transactions', 'Budget', 'Holidays', 'Settings'].forEach(label => {
      expect(nav).toHaveTextContent(label);
    });
    expect(screen.getByRole('link', { name: /Overview/ })).toHaveAttribute('aria-current', 'page');
  });

  it('navigates between pages from the sidebar', () => {
    const router = renderAt('/');
    fireEvent.click(screen.getByRole('link', { name: /Budget/ }));
    expect(screen.getByRole('heading', { level: 1, name: 'Budget' })).toBeInTheDocument();
    expect(screen.getByText('Budget section')).toBeInTheDocument();
    expect(document.title).toBe('Budget · SigmaSpend');

    fireEvent.click(screen.getByRole('link', { name: /Settings/ }));
    expect(router.state.location.pathname).toBe('/settings/accounts');
  });

  it('shows Settings as tabs, one section per tab, each with its own URL', () => {
    const router = renderAt('/settings');
    expect(router.state.location.pathname).toBe('/settings/accounts');
    expect(screen.getByText('Accounts section')).toBeInTheDocument();
    expect(screen.queryByText('Rules section')).not.toBeInTheDocument();

    const tabs = screen.getByRole('navigation', { name: 'Settings sections' });
    expect(tabs).toHaveTextContent('AccountsCategoriesRulesBackupLogs');

    fireEvent.click(screen.getByRole('link', { name: 'Rules' }));
    expect(router.state.location.pathname).toBe('/settings/rules');
    expect(screen.getByText('Rules section')).toBeInTheDocument();
    expect(screen.queryByText('Accounts section')).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Rules' })).toHaveAttribute('aria-current', 'page');
    // The sidebar's Settings link stays highlighted on every tab.
    expect(screen.getByRole('link', { name: /Settings/ })).toHaveAttribute('aria-current', 'page');
  });

  it('opens a Settings tab directly from its URL, and redirects unknown tabs', () => {
    renderAt('/settings/logs');
    expect(screen.getByText('Logs section')).toBeInTheDocument();
  });

  it('redirects an unknown Settings tab to Accounts', () => {
    const router = renderAt('/settings/nope');
    expect(router.state.location.pathname).toBe('/settings/accounts');
  });

  it('opens the Import pop-up from the sidebar on any page', () => {
    renderAt('/budget');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Import statement' }));
    expect(screen.getByRole('dialog', { name: 'Import dialog' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Close import' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('also offers Import from the Overview page header', () => {
    renderAt('/');
    const buttons = screen.getAllByRole('button', { name: 'Import statement' });
    expect(buttons).toHaveLength(2); // sidebar + page header
    fireEvent.click(buttons[1]);
    expect(screen.getByRole('dialog', { name: 'Import dialog' })).toBeInTheDocument();
  });

  it('adds a trip from the Holidays page header', () => {
    renderAt('/holidays');
    expect(screen.queryByText('Adding a trip')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: '+ Add trip' }));
    expect(screen.getByText('Adding a trip')).toBeInTheDocument();
  });

  it('drills down from a chart by linking to Transactions with the filters in the URL', () => {
    const router = renderAt('/');
    fireEvent.click(screen.getByRole('button', { name: 'Drill into Food' }));
    expect(router.state.location.pathname).toBe('/transactions');
    expect(router.state.location.search).toBe('?category=Food&start_date=2026-01-01');
    expect(screen.getByRole('heading', { level: 1, name: 'Transactions' })).toBeInTheDocument();
  });

  it('opens a holiday\'s transactions from the Holidays page, and Back returns', async () => {
    const router = renderAt('/holidays');
    fireEvent.click(screen.getByRole('button', { name: 'View trip transactions' }));
    expect(router.state.location.pathname).toBe('/transactions');
    expect(router.state.location.search).toBe('?holiday_id=3');

    await act(() => router.navigate(-1));
    expect(router.state.location.pathname).toBe('/holidays');
  });

  it('opens the Investments page from the sidebar, and adds balances from its header', () => {
    renderAt('/');
    fireEvent.click(screen.getByRole('link', { name: /Investments/ }));
    expect(screen.getByRole('heading', { level: 1, name: 'Investments & savings' })).toBeInTheDocument();
    expect(document.title).toBe('Investments & savings · SigmaSpend');
    fireEvent.click(screen.getByRole('button', { name: 'Update balances' }));
    expect(screen.getByText('Investments section (adding balances)')).toBeInTheDocument();
  });

  it('opens the Tax page from the sidebar', () => {
    const router = renderAt('/');
    fireEvent.click(screen.getByRole('link', { name: /Tax/ }));
    expect(router.state.location.pathname).toBe('/tax');
    expect(screen.getByRole('heading', { level: 1, name: 'Tax' })).toBeInTheDocument();
    expect(screen.getByText('Tax section')).toBeInTheDocument();
  });

  it('opens the Property page from the sidebar', () => {
    const router = renderAt('/');
    fireEvent.click(screen.getByRole('link', { name: /Property/ }));
    expect(router.state.location.pathname).toBe('/property');
    expect(screen.getByRole('heading', { level: 1, name: 'Property' })).toBeInTheDocument();
    expect(screen.getByText('Property section')).toBeInTheDocument();
  });

  it('shows the ledger on the Transactions page', () => {
    renderAt('/transactions');
    expect(screen.getByTestId('ledger')).toBeInTheDocument();
  });

  it('redirects unknown paths to Overview', () => {
    const router = renderAt('/nope');
    expect(router.state.location.pathname).toBe('/');
    expect(screen.getByRole('heading', { level: 1, name: 'Overview' })).toBeInTheDocument();
  });
});
