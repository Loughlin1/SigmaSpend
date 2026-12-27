// src/features/automation/components/RuleManager/RuleManager.jsx
// Settings → Rules: keyword rules that file imported transactions into categories.
// Search and pages are kept here; adding and editing happen in a dialog.
import { useEffect, useState } from 'react';
import SettingsPanel, { SettingsEmpty } from '../../../../components/SettingsPanel';
import ConfirmationModal from '../../../../components/ui/ConfirmationModal';
import Toast from '../../../../components/ui/Toast';
import { getCategoryDisplay } from '../../../../utils/formatters';
import RuleDialog from './RuleDialog';
import '../../../../styles/lists.css';
import '../../../../styles/filters.css';

const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

export default function RuleManager({
  rules = [],
  categories = [],
  pagination = { page: 1, pages: 1, total: 0 },
  onCreateRule,
  onUpdateRule,
  onDeleteRule,
  fetchRules,
  loading,
  error,
}) {
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [loaded, setLoaded] = useState(false);
  const [dialog, setDialog] = useState(null); // null | { rule } (rule null = adding)
  const [deleting, setDeleting] = useState(null);
  const [toast, setToast] = useState(null);

  // Wait for typing to pause before searching; page changes load at once.
  useEffect(() => {
    const timer = setTimeout(() => {
      Promise.resolve(fetchRules?.(search, page)).finally(() => setLoaded(true));
    }, search ? 300 : 0);
    return () => clearTimeout(timer);
  }, [search, page, fetchRules]);

  const reload = () => fetchRules?.(search, page);
  const notify = (message) => setToast({ id: Date.now(), message });

  const save = async (data) => {
    if (dialog?.rule) {
      await onUpdateRule(dialog.rule.id, data);
      await reload();
      notify(`Saved the “${data.keyword}” rule.`);
    } else {
      const created = await onCreateRule(data);
      await reload();
      const applied = created?.applied_count;
      notify(applied ? `Added the “${data.keyword}” rule and filed ${plural(applied, 'transaction')}.` : `Added the “${data.keyword}” rule.`);
    }
    setDialog(null);
  };

  const confirmDelete = async () => {
    const target = deleting;
    setDeleting(null);
    await onDeleteRule?.(target.id);
    // The page's only rule is gone: go back a page (which loads it) rather than show an empty one.
    if (rules.length === 1 && page > 1) setPage(p => p - 1);
    else await reload();
    notify(`Deleted the “${target.keyword}” rule.`);
  };

  const addButton = (
    <button type="button" className="button" onClick={() => setDialog({ rule: null })}>+ Add rule</button>
  );
  const noRulesAtAll = loaded && !search && pagination.total === 0 && !loading;

  return (
    <SettingsPanel
      title="Rules"
      description="When an imported transaction contains a rule’s keyword, it’s filed under that rule’s category automatically."
      actions={!noRulesAtAll && addButton}
    >
      {error && <p className="errorText" role="alert">{typeof error === 'string' ? error : 'Something went wrong with your rules.'}</p>}

      {noRulesAtAll ? (
        <SettingsEmpty title="No rules yet">
          <p>Add a rule here, or create one from a transaction on the Transactions page.</p>
          {addButton}
        </SettingsEmpty>
      ) : (
        <>
          <div className="settings-toolbar">
            <input
              type="search"
              className="ledger-filters__input settings-toolbar__search"
              placeholder="Search keywords or categories…"
              aria-label="Search rules"
              value={search}
              onChange={e => { setSearch(e.target.value); setPage(1); }}
            />
            {loaded && (
              <span className="settings-toolbar__count" aria-live="polite">
                {search ? `${pagination.total} ${pagination.total === 1 ? 'match' : 'matches'}` : plural(pagination.total, 'rule')}
              </span>
            )}
          </div>

          {!loaded ? (
            <p className="settings-panel__note">Loading rules…</p>
          ) : rules.length === 0 ? (
            <p className="settings-panel__note">No rules match “{search}”.</p>
          ) : (
            <div className={`settings-table-wrap${loading ? ' settings-table-wrap--loading' : ''}`} aria-busy={loading}>
              <table className="settings-table">
                <thead>
                  <tr>
                    <th>Keyword</th>
                    <th>Looks in</th>
                    <th>Files under</th>
                    <th className="settings-table__actions-col"><span className="visually-hidden">Actions</span></th>
                  </tr>
                </thead>
                <tbody>
                  {rules.map(rule => (
                    <tr key={rule.id}>
                      <td><span className="settings-chip settings-chip--keyword">{rule.keyword}</span></td>
                      <td style={{ textTransform: 'capitalize' }}>{rule.match_field || 'description'}</td>
                      <td>
                        <span className="ledger-cat">
                          <span aria-hidden="true">{getCategoryDisplay(rule.category_id, categories).icon} </span>
                          {rule.category?.name || `Category #${rule.category_id}`}
                        </span>
                      </td>
                      <td>
                        <div className="ledger-row__actions">
                          <button
                            type="button"
                            className="ledger-row__action"
                            title="Edit"
                            aria-label={`Edit the ${rule.keyword} rule`}
                            onClick={() => setDialog({ rule })}
                          >
                            ✏️
                          </button>
                          <button
                            type="button"
                            className="ledger-row__action ledger-row__action--delete"
                            title="Delete"
                            aria-label={`Delete the ${rule.keyword} rule`}
                            onClick={() => setDeleting(rule)}
                          >
                            🗑️
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {pagination.pages > 1 && (
            <div className="settings-pager">
              <div className="ledger-pager">
                <button type="button" className="inlineButton ledger-pager__btn" aria-label="Previous page" disabled={page <= 1 || loading} onClick={() => setPage(p => p - 1)}>‹</button>
                <span className="ledger-pager__label">Page <strong>{pagination.page}</strong> of {pagination.pages}</span>
                <button type="button" className="inlineButton ledger-pager__btn" aria-label="Next page" disabled={page >= pagination.pages || loading} onClick={() => setPage(p => p + 1)}>›</button>
              </div>
            </div>
          )}
        </>
      )}

      {dialog && (
        <RuleDialog
          key={dialog.rule?.id ?? 'new'}
          rule={dialog.rule}
          categories={categories}
          onSave={save}
          onClose={() => setDialog(null)}
        />
      )}

      <ConfirmationModal
        isOpen={!!deleting}
        title={deleting ? `Delete the “${deleting.keyword}” rule?` : ''}
        message="Transactions it has already filed stay where they are. Future imports that match it will come in uncategorised. This can’t be undone."
        confirmText="Delete rule"
        onConfirm={confirmDelete}
        onCancel={() => setDeleting(null)}
      />

      <Toast key={toast?.id} message={toast?.message} onDismiss={() => setToast(null)} />
    </SettingsPanel>
  );
}
