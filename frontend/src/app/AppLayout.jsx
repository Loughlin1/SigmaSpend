// src/app/AppLayout.jsx
// App shell: sidebar navigation (a top bar on narrow screens), the global
// "Import statement" pop-up, and the current page.
import { useCallback, useState } from 'react';
import { NavLink, Outlet, ScrollRestoration } from 'react-router';
import logo from '../assets/logo.png';
import Footer from '../components/Footer';
import ImportStatementDialog from '../components/ImportStatementDialog';
import { useAppData } from './appData';
import { NAV_ITEMS } from './navigation';
import '../styles/layout.css';

export default function AppLayout() {
  const { accounts, fetchHolidays } = useAppData();
  const [importOpen, setImportOpen] = useState(false);
  // Bumped after each import; pages use it to reload what they show.
  const [importCount, setImportCount] = useState(0);

  const openImport = useCallback(() => setImportOpen(true), []);
  const closeImport = useCallback(() => setImportOpen(false), []);
  const handleImported = useCallback(() => {
    setImportCount(n => n + 1);
    fetchHolidays(); // holiday totals can change with new transactions
  }, [fetchHolidays]);

  return (
    <div className="app-shell">
      {/* New page → top of the page; Back/Forward → where you were. Ledger filter and
          paging updates opt out with preventScrollReset (see useExpenseFilters). */}
      <ScrollRestoration />
      <aside className="app-sidebar">
        <NavLink to="/" className="app-brand" aria-label="SigmaSpend home">
          <img src={logo} alt="" width="36" height="36" className="app-brand__logo" />
          <span className="app-brand__name">SigmaSpend</span>
        </NavLink>

        <button type="button" className="app-import-btn" onClick={openImport} aria-label="Import statement">
          <span aria-hidden="true">⤒</span>
          <span className="app-import-btn__label">Import statement</span>
        </button>

        <nav className="app-nav" aria-label="Main">
          {NAV_ITEMS.map(item => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              className={({ isActive }) => `app-nav__link${isActive ? ' app-nav__link--active' : ''}`}
            >
              <span className="app-nav__icon" aria-hidden="true">{item.icon}</span>
              <span className="app-nav__label">{item.label}</span>
            </NavLink>
          ))}
        </nav>

        <p className="app-sidebar__tagline">
          Private, local spending tracker.
        </p>
      </aside>

      <main className="app-main">
        <div className="page">
          <Outlet context={{ openImport, importCount }} />
          <Footer />
        </div>
      </main>

      <ImportStatementDialog
        isOpen={importOpen}
        onClose={closeImport}
        accounts={accounts}
        onImported={handleImported}
      />
    </div>
  );
}
