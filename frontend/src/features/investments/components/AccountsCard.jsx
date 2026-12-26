// "Your accounts": each investment and savings account with its latest balance, when it
// was last updated and the change since the balance before, totalled by type and overall.
// Accounts are listed by type (investments, then cash savings) or, once you have groups,
// by group: under each of their groups with a subtotal per group, then any not in a group.
// Groups are made, renamed, edited and deleted from here.
import { useState } from 'react';
import HowItWorks from './HowItWorks';
import { formatGBP } from '../../dashboard/utils/dashboard';
import { accountGrowth, accountSections, accountTotals, ageLabel, dayLabel, daysBetween, KIND_LABELS, STALE_DAYS, typeSections } from '../investmentMath';
import '../../../styles/lists.css';

const LAYOUTS = [
  { key: 'group', label: 'By group' },
  { key: 'type', label: 'By type' },
];

function Change({ change, since }) {
  if (change === null || change === undefined) return <span className="pay-table__muted">—</span>;
  if (change === 0) return <span className="pay-table__muted">No change</span>;
  return (
    <span className={change > 0 ? 'pay-up' : 'pay-down'} title={since ? `Since ${dayLabel(since)}` : undefined}>
      <span aria-hidden="true">{change > 0 ? '▲ ' : '▼ '}</span>
      {formatGBP(change, { signed: true })}
    </span>
  );
}

/** A group's name, with a pencil to rename it in place: Enter or ✓ saves, Escape or ✕ cancels. */
function GroupName({ group, groups, onRename }) {
  const [draft, setDraft] = useState(null);
  const [problem, setProblem] = useState(null);
  const [saving, setSaving] = useState(false);
  const cancel = () => { setDraft(null); setProblem(null); };

  const save = async () => {
    const name = draft.trim();
    if (!name) { setProblem('Give the group a name.'); return; }
    if (name === group.name) { cancel(); return; }
    if (groups.some(g => g.id !== group.id && g.name.toLowerCase() === name.toLowerCase())) {
      setProblem(`You already have a group called ${name}.`);
      return;
    }
    setSaving(true);
    const ok = await onRename(group, name);
    setSaving(false);
    if (ok !== false) cancel();
  };

  if (draft === null) {
    return (
      <span className="inv-group-name">
        {group.name}
        <button type="button" className="ledger-row__action" title="Rename"
          aria-label={`Rename group ${group.name}`} onClick={() => setDraft(group.name)}>
          ✏️
        </button>
      </span>
    );
  }
  return (
    <form className="inv-group-rename" onSubmit={e => { e.preventDefault(); save(); }}>
      <input
        type="text"
        className="inv-group-rename__input"
        value={draft}
        maxLength={100}
        aria-label={`New name for ${group.name}`}
        aria-invalid={problem ? true : undefined}
        autoFocus
        onFocus={e => e.target.select()}
        disabled={saving}
        onChange={e => { setDraft(e.target.value); setProblem(null); }}
        onKeyDown={e => { if (e.key === 'Escape') { e.preventDefault(); cancel(); } }}
      />
      <button type="submit" className="ledger-row__action" title="Save name" aria-label="Save name" disabled={saving}>✓</button>
      <button type="button" className="ledger-row__action" title="Cancel" aria-label="Cancel renaming" onClick={cancel}>✕</button>
      {problem && <span className="inv-group-rename__problem" role="alert">{problem}</span>}
    </form>
  );
}

// "+5.1%" and the £ growth since the account's first balance; only for accounts with words
// that link their transactions, as otherwise money put in would count as growth.
function Growth({ account: a, history }) {
  const g = a.match_terms?.length ? accountGrowth(history, a.id) : null;
  if (!g || g.pct === null) {
    return (
      <span className="pay-table__muted" title={a.match_terms?.length ? 'Needs two balances' : 'Add words to link its transactions (Edit) to see its growth'}>—</span>
    );
  }
  const sign = g.growth < 0 ? '−' : '+';
  return (
    <span className={g.growth < 0 ? 'pay-down' : 'pay-up'}>
      {sign}{Math.abs(g.pct * 100).toFixed(1)}%
      <span className="inv-note">{sign}{formatGBP(Math.abs(g.growth))} since {dayLabel(g.since, { month: 'short', year: 'numeric' })}</span>
    </span>
  );
}

function AccountRow({ account: a, history, today, onEdit, onRemove }) {
  const age = a.balance_date && today && !a.is_closed ? daysBetween(a.balance_date, today) : null;
  const stale = age !== null && age > STALE_DAYS;
  return (
    <tr className={a.is_closed ? 'inv-closed' : undefined}>
      <th scope="row">
        {a.name}
        {a.is_closed && <span className="pay-table__tag inv-tag--closed">Closed</span>}
        {a.provider && <span className="inv-note">{a.provider}</span>}
        {a.alsoIn?.length > 0 && <span className="inv-note">Also in {a.alsoIn.join(', ')}</span>}
      </th>
      <td className="inv-hide-narrow">
        <span className={`inv-kind inv-kind--${a.kind}`}>{KIND_LABELS[a.kind]}</span>
      </td>
      <td className="num">{a.balance === null ? <span className="pay-table__muted">Not set</span> : formatGBP(a.balance)}</td>
      <td>
        {a.balance_date
          ? (stale
            ? <span className="inv-stale" title={`Not updated for ${ageLabel(age)}`}>{dayLabel(a.balance_date)}<span className="inv-note">{ageLabel(age)} ago</span></span>
            : dayLabel(a.balance_date))
          : <span className="pay-table__muted">—</span>}
      </td>
      <td className="num"><Change change={a.change} since={a.change_since} /></td>
      <td className="num"><Growth account={a} history={history} /></td>
      <td className="pay-table__actions">
        <button type="button" className="inlineButton" onClick={() => onEdit(a)} aria-label={`Edit ${a.name}`}>Edit</button>
        <button type="button" className="inlineButton pay-table__remove" onClick={() => onRemove(a)} aria-label={`Delete ${a.name}`}>Delete</button>
      </td>
    </tr>
  );
}

export default function AccountsCard({
  accounts, groups = [], history = [], today, onAddAccount, onEdit, onRemove,
  onAddGroup, onEditGroup, onRemoveGroup, onRenameGroup,
}) {
  const [layout, setLayout] = useState('group');
  const totals = accountTotals(accounts);
  const grouped = groups.length > 0 && layout === 'group';
  const sections = grouped ? accountSections(groups, accounts, history) : typeSections(accounts, history);
  const rowProps = { history, today, onEdit, onRemove };
  return (
    <section className="dash-card" aria-labelledby="inv-accounts-title">
      <header className="dash-card__header">
        <div>
          <h2 id="inv-accounts-title" className="dash-card__title">Your accounts</h2>
          <HowItWorks summary="Your investment and savings accounts, kept apart from your bank accounts.">
            <p>
              Update their balances whenever you check them; each keeps its last balance until you enter a new one.
              Dates over a month old turn amber. Point at an account to edit or delete it.
            </p>
            <p>
              Put accounts in groups, for example everything for retirement, to see their total; an account can be in
              more than one group.
            </p>
            <p>
              <strong>Growth</strong> is how much an account has grown since you first entered its balance, not counting
              the money you put in, as a share of what you started with plus what you put in. It needs the words that
              link the account’s transactions (<strong>Edit</strong>), so that money you put in isn’t counted as growth.
            </p>
          </HowItWorks>
        </div>
        <div className="inv-card-actions">
          <button type="button" className="inlineButton" onClick={onAddAccount}>+ Add account</button>
          {accounts.length > 0 && onAddGroup && <button type="button" className="inlineButton" onClick={onAddGroup}>+ New group</button>}
        </div>
      </header>

      {accounts.length === 0 ? (
        <p className="pay-empty">
          No accounts yet. Add each one you hold, for example a Stocks &amp; Shares ISA, a pension or a savings
          account, then enter what each is worth.
        </p>
      ) : (
        <>
        {groups.length > 0 && (
          <div className="inv-split__control inv-accounts-layout" role="group" aria-label="List accounts">
            {LAYOUTS.map(l => (
              <button key={l.key} type="button" className={`inv-chip${layout === l.key ? ' inv-chip--on' : ''}`}
                aria-pressed={layout === l.key} onClick={() => setLayout(l.key)}>
                {l.label}
              </button>
            ))}
          </div>
        )}
        <div className="pay-table-wrap">
          <table className="pay-table inv-accounts-table">
            <thead>
              <tr>
                <th scope="col">Account</th>
                <th scope="col" className="inv-hide-narrow">Type</th>
                <th scope="col" className="num">Balance</th>
                <th scope="col">Last updated</th>
                <th scope="col" className="num">Change</th>
                <th scope="col" className="num">Growth</th>
                <th scope="col"><span className="pay-sr-only">Actions</span></th>
              </tr>
            </thead>
            {sections.map(sec => (
              <tbody key={sec.key} className="inv-account-group" aria-label={sec.name}>
                <tr className="inv-account-group__head">
                  <th scope="rowgroup">
                    {sec.group && onRenameGroup
                      ? <GroupName key={sec.group.name} group={sec.group} groups={groups} onRename={onRenameGroup} />
                      : sec.name}
                  </th>
                  <td className="inv-hide-narrow" />
                  <td className="num">{formatGBP(sec.total)}</td>
                  <td />
                  <td className="num"><Change change={sec.change} since={sec.changeSince} /></td>
                  <td />
                  <td className="pay-table__actions">
                    {sec.group && (
                      <>
                        <button type="button" className="inlineButton" onClick={() => onEditGroup(sec.group)}
                          aria-label={`Edit group ${sec.name}`}>Edit</button>
                        <button type="button" className="inlineButton pay-table__remove" onClick={() => onRemoveGroup(sec.group)}
                          aria-label={`Delete group ${sec.name}`}>Delete</button>
                      </>
                    )}
                  </td>
                </tr>
                {sec.accounts.map(a => <AccountRow key={a.id} account={a} {...rowProps} />)}
              </tbody>
            ))}
            <tfoot>
              {grouped && (<>
              <tr>
                <th scope="row">Investments</th><td className="inv-hide-narrow" />
                <td className="num">{formatGBP(totals.investments)}</td><td colSpan={4} />
              </tr>
              <tr>
                <th scope="row">Cash savings</th><td className="inv-hide-narrow" />
                <td className="num">{formatGBP(totals.savings)}</td><td colSpan={4} />
              </tr>
              </>)}
              <tr className="inv-total-row">
                <th scope="row">Total</th><td className="inv-hide-narrow" />
                <td className="num">{formatGBP(totals.total)}</td><td colSpan={4} />
              </tr>
            </tfoot>
          </table>
        </div>
        {grouped && sections.some(sec => sec.accounts.some(a => a.alsoIn.length > 0)) && (
          <p className="pc-field__hint inv-footnote">An account in more than one group is listed under each; the totals count it once.</p>
        )}
        </>
      )}
    </section>
  );
}
