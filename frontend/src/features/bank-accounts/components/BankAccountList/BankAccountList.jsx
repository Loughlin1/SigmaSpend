// src/features/bank-accounts/components/BankAccountList/BankAccountList.jsx
// Settings → Accounts: each bank account and how its statements are read.
// Adding and editing happen in a dialog.
import { useState } from 'react';
import SettingsPanel, { SettingsEmpty } from '../../../../components/SettingsPanel';
import Toast from '../../../../components/ui/Toast';
import AccountDialog from '../AccountDialog';
import { LAYOUTS } from '../../accountLayouts';
import '../../../../styles/lists.css';

function Columns({ account }) {
  const m = account.mappings ?? {};
  const cols = account.amount_style === 'split_columns'
    ? [['Date', m.date_column], ['Description', m.description_column], ['Out', m.amount_out_column], ['In', m.amount_in_column]]
    : [['Date', m.date_column], ['Description', m.description_column], ['Amount', m.amount_column]];
  return (
    <div className="settings-chips">
      {cols.map(([label, value]) => (
        <span key={label} className="settings-chip">
          <span className="settings-chip__label">{label}</span>{value || '—'}
        </span>
      ))}
    </div>
  );
}

export default function BankAccountList({ accounts = [], loading, error, onAccountUpdated, onAccountCreated }) {
  const [dialog, setDialog] = useState(null); // null | { account } (account null = adding)
  const [toast, setToast] = useState(null);

  const withId = (a) => ({ ...a, account_id: a.account_id ?? a.id });

  const saved = async (payload) => {
    const editing = !!dialog?.account;
    await (editing ? onAccountUpdated : onAccountCreated)?.();
    setDialog(null);
    setToast({ id: Date.now(), message: editing ? `Saved ${payload.account_name}.` : `Added ${payload.account_name}.` });
  };

  const addButton = (
    <button type="button" className="button" onClick={() => setDialog({ account: null })}>+ Add account</button>
  );

  return (
    <SettingsPanel
      title="Bank accounts"
      description="Each account remembers how its bank lays out statements, so imports read the right columns."
      actions={accounts.length > 0 && addButton}
    >
      {error && <p className="errorText" role="alert">Couldn’t load your accounts. Check the backend is running, then reload.</p>}

      {loading && accounts.length === 0 ? (
        <p className="settings-panel__note">Loading accounts…</p>
      ) : accounts.length === 0 ? (
        <SettingsEmpty title="No bank accounts yet">
          <p>Add an account for each bank you import statements from.</p>
          {addButton}
        </SettingsEmpty>
      ) : (
        <div className="settings-table-wrap">
          <table className="settings-table">
            <thead>
              <tr>
                <th>Account</th>
                <th className="settings-table__hide-sm">Statement layout</th>
                <th>Column headings</th>
                <th className="settings-table__actions-col"><span className="visually-hidden">Actions</span></th>
              </tr>
            </thead>
            <tbody>
              {accounts.map(withId).map(account => (
                <tr key={account.account_id}>
                  <td>
                    <span className="settings-table__primary">{account.account_name}</span>
                    <span className="settings-table__secondary">{account.bank_name}</span>
                  </td>
                  <td className="settings-table__hide-sm">
                    <div className="settings-chips">
                      <span>{LAYOUTS.find(l => l.key === account.amount_style)?.label ?? account.amount_style}</span>
                      {account.invert_amounts && <span className="settings-chip settings-chip--flag">Credit card</span>}
                      {account.is_savings && <span className="settings-chip settings-chip--flag">Savings</span>}
                      {account.mappings?.pdf_regex && <span className="settings-chip">PDF pattern</span>}
                    </div>
                  </td>
                  <td><Columns account={account} /></td>
                  <td>
                    <div className="ledger-row__actions">
                      <button
                        type="button"
                        className="ledger-row__action"
                        title="Edit"
                        aria-label={`Edit ${account.account_name}`}
                        onClick={() => setDialog({ account })}
                      >
                        ✏️
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {dialog && (
        <AccountDialog
          key={dialog.account?.account_id ?? 'new'}
          account={dialog.account}
          onSaved={saved}
          onClose={() => setDialog(null)}
        />
      )}

      <Toast key={toast?.id} message={toast?.message} onDismiss={() => setToast(null)} />
    </SettingsPanel>
  );
}
