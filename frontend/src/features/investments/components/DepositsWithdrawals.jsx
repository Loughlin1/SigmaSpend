// "Deposits & Withdrawals": the categories that count as investing and saving, the
// average put in to each a month over the chosen period (net of withdrawals; projections
// start from these), and every transaction in those categories. Money out of a bank account
// is a deposit; money in to one is a withdrawal. Click Investing or Saving to show only its
// transactions. Each transaction shows the investment or savings account it's linked to by
// the words set on the accounts, and you can show one account's, one group's, or those not
// linked to any. A table totals the deposits and withdrawals linked to each account, or to
// each group's accounts; click a row to list its transactions. The period and the loaded
// transactions come from the page, which uses the same averages elsewhere.
import { useState } from 'react';
import CategoryChooser from './CategoryChooser';
import HowItWorks from './HowItWorks';
import LinkDialog from './LinkDialog';
import { formatGBP } from '../../dashboard/utils/dashboard';
import {
  accountDepositTotals, averagePeriodText, dayLabel, depositTotals, DW_PERIODS, groupDepositTotals, matchesLink,
} from '../investmentMath';

const KINDS = [
  { key: 'investing', label: 'Investing', field: 'monthly_investing', swatch: 'investments' },
  { key: 'saving', label: 'Saving', field: 'monthly_saving', swatch: 'savings' },
];

export default function DepositsWithdrawals({
  summary, categories = [], onSaveCategories, period, onPeriodChange: setPeriod, range, movements, averages,
  onOpenTransactions, onLink,
}) {
  const [linkingTx, setLinking] = useState(null);
  const [kind, setKind] = useState('all');
  const [link, setLink] = useState('all');
  const [totalsBy, setTotalsBy] = useState('account');
  const investing = summary.investment_categories ?? [];
  const saving = summary.savings_categories ?? [];
  const { transactions, loading, error } = movements;

  const accounts = summary.accounts ?? [];
  // Linked by their words, or by payslips naming them as the pension account.
  const linkable = accounts.filter(a => a.match_terms?.length || transactions.some(t => t.linked_account_id === a.id));
  const linking = linkable.length > 0;
  const groups = summary.groups ?? [];
  const ofKind = transactions.filter(t => kind === 'all' || t.kind === kind);
  const shown = ofKind.filter(t => !linking || matchesLink(t, link, groups));
  const groupView = totalsBy === 'group' && groups.length > 0;
  const totalsRows = !linking ? []
    : groupView
      ? groupDepositTotals(groups, ofKind).map(g => ({ ...g, key: `g:${g.id}` }))
      : accountDepositTotals(summary.accounts ?? [], ofKind).map(a => ({ ...a, key: a.id }));
  const unlinked = shown.filter(t => t.linked_account_id == null).length;
  const totals = depositTotals(shown);
  const shownCategories = kind === 'investing' ? investing : kind === 'saving' ? saving : [...investing, ...saving];
  const noCategories = investing.length === 0 && saving.length === 0 && transactions.length === 0;

  const openAll = onOpenTransactions && shownCategories.length > 0
    ? () => onOpenTransactions({ category: shownCategories.map(c => c.name).join(','), ...range })
    : null;

  return (
    <section className="dash-card" aria-labelledby="inv-dw-title">
      <header className="dash-card__header">
        <div>
          <h2 id="inv-dw-title" className="dash-card__title">Deposits &amp; Withdrawals</h2>
          <HowItWorks summary="What you put in to your investing and saving categories, and what you took back out.">
            <p>
              Money out of a bank account is a deposit; money in to one is a withdrawal. For a bank account marked
              as a savings account in Settings it’s the other way round.
            </p>
            <p>
              Investing and Saving show the average put in each month over the period you choose, after any
              withdrawals. They’re also the monthly amounts your projections start from.
            </p>
            <p>
              When money leaving one of your accounts arrives in another within a few days (same category and amount),
              it’s one transfer: it shows once, with the account it went to, and isn’t counted as a withdrawal.
            </p>
            <p>
              Each is linked to an investment or savings account when it mentions one of the account’s words. By group,
              a group’s figures come from its accounts’ transactions; groups can share accounts, so they needn’t add up
              to the totals.
            </p>
            <p>
              Pension taken from your pay never reaches your bank, so it comes from the payslips you add on the Pay
              page: your contribution and your employer’s, on the pay date, for the pension account you chose there.
            </p>
          </HowItWorks>
          <CategoryChooser categories={categories} summary={summary} onSave={onSaveCategories} />
        </div>
        {openAll && (
          <div className="inv-card-actions">
            <button type="button" className="link-button" onClick={openAll}>See in Transactions →</button>
          </div>
        )}
      </header>

      <div className="inv-dw-controls">
        <div className="inv-contrib" role="group" aria-label="Average a month">
          {KINDS.map(k => (
            <button key={k.key} type="button" className={`inv-contrib__item${kind === k.key ? ' inv-contrib__item--on' : ''}`}
              aria-pressed={kind === k.key} title={kind === k.key ? 'Show both' : `Show only ${k.label.toLowerCase()}`}
              onClick={() => setKind(kind === k.key ? 'all' : k.key)}>
              <span className="inv-contrib__label">
                <span className={`pay-legend__swatch pay-legend__swatch--bar inv-swatch--${k.swatch}`} aria-hidden="true" />{k.label}
              </span>
              <strong>{formatGBP(averages?.[k.field] ?? 0)}</strong> <span className="inv-contrib__per">a month</span>
            </button>
          ))}
        </div>
        <div className="inv-dw-selects">
        {linking && (
          <label className="inv-dw-period">
            <span className="pay-sr-only">Linked to</span>
            <select className="pc-select" value={link} onChange={e => setLink(e.target.value)} aria-label="Linked to">
              <option value="all">Every account</option>
              {groups.length > 0 && (
                <optgroup label="Groups">
                  {groups.map(g => <option key={g.id} value={`g:${g.id}`}>{g.name}</option>)}
                </optgroup>
              )}
              <optgroup label="Accounts">
                {linkable.map(a => <option key={a.id} value={String(a.id)}>{a.name}</option>)}
              </optgroup>
              <option value="none">Not linked to an account</option>
            </select>
          </label>
        )}
        <label className="inv-dw-period">
          <span className="pay-sr-only">Period</span>
          <select className="pc-select" value={period} onChange={e => setPeriod(e.target.value)} aria-label="Period">
            {DW_PERIODS.map(p => <option key={p.key} value={p.key}>{p.label}</option>)}
          </select>
        </label>
        </div>
      </div>

      {!noCategories && (
        <p className="pc-field__hint inv-contrib__note">
          Average put in each month {averagePeriodText(averages)}, after withdrawals; your projections start from these.
          Click one to show only its transactions.
        </p>
      )}
      {error && <p className="pc-error" role="alert">{error}</p>}
      {noCategories ? (
        <p className="pay-empty">Choose the categories that count as investing and saving (above) to see their transactions here.</p>
      ) : (
        <div className={loading ? 'budget-page__loading' : undefined} aria-busy={loading}>
          <div className="inv-dw-totals" aria-label="Totals">
            <div><span>Deposits</span><strong>{formatGBP(totals.deposits, { decimals: 2 })}</strong></div>
            <div><span>Withdrawals</span><strong>{formatGBP(totals.withdrawals, { decimals: 2 })}</strong></div>
            <div><span>Net put in</span><strong>{formatGBP(totals.net, { decimals: 2, signed: true })}</strong></div>
            <div><span>Transactions</span><strong>{shown.length}</strong></div>
            {linking && unlinked > 0 && link !== 'none' && (
              <div>
                <span>Not linked</span>
                <strong><button type="button" className="link-button inv-dw-unlinked" onClick={() => setLink('none')}>{unlinked}</button></strong>
              </div>
            )}
          </div>

          {linking && link === 'none' && unlinked > 0 && (
            <p className="pc-field__hint inv-dw-hint">
              Use <strong>Link…</strong> on a transaction to add its words to the account it went to; others like it
              will link too.
            </p>
          )}
          {!linking && accounts.length > 0 && shown.length > 0 && (
            <p className="pc-field__hint inv-dw-hint">
              Link these to your investment and savings accounts: <strong>Edit</strong> an account in Your accounts and
              add the words its transactions mention.
            </p>
          )}

          {totalsRows.length > 0 && (
            <div className="pay-table-wrap inv-dw-groups">
              {groups.length > 0 && (
                <div className="inv-split__control inv-dw-groups__by" role="group" aria-label="Totals by">
                  {[['account', 'By account'], ['group', 'By group']].map(([key, label]) => (
                    <button key={key} type="button" className={`inv-chip${totalsBy === key ? ' inv-chip--on' : ''}`}
                      aria-pressed={totalsBy === key} onClick={() => setTotalsBy(key)}>
                      {label}
                    </button>
                  ))}
                </div>
              )}
              <table className="pay-table" aria-label={groupView ? 'Totals by group' : 'Totals by account'}>
                <thead>
                  <tr>
                    <th scope="col">{groupView ? 'Group' : 'Account'}</th>
                    <th scope="col" className="num">Deposits</th>
                    <th scope="col" className="num">Withdrawals</th>
                    <th scope="col" className="num">Net put in</th>
                    <th scope="col" className="num">Transactions</th>
                  </tr>
                </thead>
                <tbody>
                  {totalsRows.map(r => (
                    <tr key={r.key} className={link === r.key ? 'inv-dw-groups__on' : undefined}>
                      <th scope="row">
                        <button type="button" className="link-button" aria-pressed={link === r.key}
                          title={`Show only ${r.name}`}
                          onClick={() => setLink(link === r.key ? 'all' : r.key)}>
                          {r.name}
                        </button>
                      </th>
                      <td className="num">{formatGBP(r.deposits, { decimals: 2 })}</td>
                      <td className="num">{r.withdrawals ? <span className="pay-down">{formatGBP(r.withdrawals, { decimals: 2 })}</span> : formatGBP(0, { decimals: 2 })}</td>
                      <td className="num">{formatGBP(r.net, { decimals: 2, signed: true })}</td>
                      <td className="num">{r.count}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <p className="pc-field__hint">Click a name to list its transactions.</p>
            </div>
          )}

          {!loading && shown.length === 0 ? (
            <p className="pay-empty">No deposits or withdrawals to show for this period.</p>
          ) : (
            <div className="pay-table-wrap inv-dw-table-wrap">
              <table className="pay-table inv-dw-table" aria-label="Deposits and withdrawals">
                <thead>
                  <tr>
                    <th scope="col">Date</th>
                    <th scope="col">Description</th>
                    <th scope="col" className="inv-hide-narrow">Account</th>
                    <th scope="col" className="inv-hide-narrow">Category</th>
                    {linking && <th scope="col" className="inv-hide-narrow">Linked to</th>}
                    <th scope="col" className="num">Deposit</th>
                    <th scope="col" className="num">Withdrawal</th>
                  </tr>
                </thead>
                <tbody>
                  {shown.map(t => (
                    <tr key={`${t.source ?? 'bank'}-${t.id}-${t.part ?? 0}`}>
                      <td>{dayLabel(t.date)}</td>
                      <th scope="row">
                        {t.description}
                        {t.notes && <span className="inv-note">{t.notes}</span>}
                      </th>
                      <td className="inv-hide-narrow">
                        {t.source === 'payslip' ? 'From your pay' : t.account_name ?? <span className="pay-table__muted">—</span>}
                        {t.transfer_to && <span className="inv-note">→ {t.transfer_to}</span>}
                        {t.transfer_from && <span className="inv-note">← {t.transfer_from}</span>}
                      </td>
                      <td className="inv-hide-narrow">
                        <span className={`inv-kind inv-kind--${t.kind === 'investing' ? 'investments' : 'savings'}`}>{t.source === 'payslip' ? 'Payslip' : t.category_name}</span>
                      </td>
                      {linking && (
                        <td className="inv-hide-narrow">
                          {t.linked_account_name ?? (
                            <>
                              <span className="pay-table__muted">Not linked</span>
                              {onLink && (
                                <button type="button" className="link-button inv-dw-link"
                                  aria-label={`Link ${t.description} to an account`} onClick={() => setLinking(t)}>
                                  Link…
                                </button>
                              )}
                            </>
                          )}
                        </td>
                      )}
                      <td className="num">{t.is_income ? '' : formatGBP(t.amount, { decimals: 2 })}</td>
                      <td className="num">{t.is_income ? <span className="pay-down">{formatGBP(t.amount, { decimals: 2 })}</span> : ''}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
      {linkingTx && (
        <LinkDialog transaction={linkingTx} accounts={accounts} onSave={onLink} onClose={() => setLinking(null)} />
      )}
    </section>
  );
}
