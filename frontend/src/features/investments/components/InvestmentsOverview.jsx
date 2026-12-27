// The Investments page's content: totals at a glance, your investment and savings accounts,
// groups of accounts, totals over time (by type, account or group), deposits and withdrawals, the money you put away each month, and projections.
import { useState } from 'react';
import ConfirmationModal from '../../../components/ui/ConfirmationModal';
import useInvestments from '../hooks/useInvestments';
import useInvestmentTransactions from '../hooks/useInvestmentTransactions';
import AccountsCard from './AccountsCard';
import AccountDialog from './AccountDialog';
import GroupDialog from './GroupDialog';
import BalanceTiles from './BalanceTiles';
import BalanceHistory from './BalanceHistory';
import HowItWorks from './HowItWorks';
import BalanceDialog from './BalanceDialog';
import DepositsWithdrawals from './DepositsWithdrawals';
import Projections from './Projections';
import {
  ageLabel, dayLabel, daysBetween, DW_PERIODS, latestBalances, periodAverages, periodRange, STALE_DAYS, todayIso,
} from '../investmentMath';
import '../../../styles/dashboard.css';
import '../../../styles/budget.css';
import '../../../styles/purchaseCheck.css';
import '../../../styles/pay.css';
import '../../../styles/investments.css';

const CONFIRM = {
  account: {
    title: c => `Delete ${c.account.name}?`,
    message: () => 'The account and every balance saved for it will be deleted. To keep its history, edit it and mark it closed instead.',
  },
  group: {
    title: c => `Delete the ${c.group.name} group?`,
    message: () => 'Only the group goes: its accounts and their balances are kept.',
  },
  date: {
    title: () => 'Remove these balances?',
    message: c => `Every account’s balance saved on ${dayLabel(c.date)} will be removed.`,
  },
};

// `adding` (from the page header) asks to update balances; with no accounts yet it adds one instead.
const SECTIONS = [
  ['inv-accounts-title', 'Accounts'],
  ['inv-history-title', 'Over time'],
  ['inv-dw-title', 'Deposits'],
  ['inv-projection-title', 'Projections'],
];

// Links to jump to each section of this long page; they stay at the top as you scroll.
function SectionLinks() {
  const go = (e, id) => {
    const heading = document.getElementById(id);
    if (!heading) return;
    e.preventDefault();
    heading.closest('section')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };
  return (
    <nav className="inv-sections" aria-label="Sections on this page">
      {SECTIONS.map(([id, label]) => (
        <a key={id} href={`#${id}`} onClick={e => go(e, id)}>{label}</a>
      ))}
    </nav>
  );
}

export default function InvestmentsOverview({ today, categories = [], onOpenTransactions, adding = false, onAddingChange }) {
  const {
    summary, settings, loading, error, saveSettings,
    createAccount, updateAccount, removeAccount, saveBalances, removeBalances,
    createGroup, updateGroup, removeGroup,
  } = useInvestments();
  const { accounts, groups, history, contributions } = summary;
  const latest = latestBalances(history);

  // The period chosen in Deposits & Withdrawals, and its transactions. The average put in a
  // month over that period (net of withdrawals) also fills the top tile and the projections.
  const [period, setPeriod] = useState('12');
  const months = DW_PERIODS.find(p => p.key === period)?.months ?? null;
  const range = periodRange(months, contributions?.end_month ?? null);
  const categoryKey = [...(summary.investment_categories ?? []), ...(summary.savings_categories ?? [])].map(c => c.id).join(',');
  // Reload when the accounts' words change, as that changes what's linked.
  const wordsKey = accounts.map(a => `${a.id}:${(a.match_terms ?? []).join('|')}`).join(',');
  const movements = useInvestmentTransactions(range, `${categoryKey};${wordsKey}`);
  // Until the transactions load, the summary's figures cover the same default period.
  const averages = (movements.range && periodAverages(movements.transactions, movements.range, contributions?.end_month))
    ?? { ...contributions, all_time: false };
  // { type: 'balances', entry? } | { type: 'account', account? } | { type: 'group', group? } | null
  const [dialog, setDialog] = useState(null);
  // { type: 'account', account } | { type: 'group', group } | { type: 'date', date }
  const [confirm, setConfirm] = useState(null);

  const requested = adding && !dialog
    ? (accounts.length ? { type: 'balances' } : { type: 'account' })
    : null;
  const open = dialog ?? requested;
  const close = () => { setDialog(null); onAddingChange?.(false); };
  const todayStr = todayIso(today);
  const lastDate = history.length ? history[history.length - 1].date : null;
  const lastAge = lastDate && accounts.some(a => !a.is_closed) ? daysBetween(lastDate, todayStr) : null;

  return (
    <div className={`pay-page${loading ? ' budget-page__loading' : ''}`}>
      {error && <p className="pc-error" role="alert">{error}</p>}

      {!loading && lastAge !== null && lastAge > STALE_DAYS && (
        <div className="inv-stale-notice" role="status">
          <span>
            Your balances were last updated on <strong>{dayLabel(lastDate)}</strong>, {ageLabel(lastAge)} ago, so the
            figures below may be out of date.
          </span>
          <button type="button" className="inlineButton" onClick={() => setDialog({ type: 'balances' })}>Update balances now</button>
        </div>
      )}

      <SectionLinks />

      <BalanceTiles history={history} contributions={averages} />

      <AccountsCard
        accounts={accounts}
        groups={groups}
        history={history}
        onAddAccount={() => setDialog({ type: 'account' })}
        today={todayStr}
        onEdit={account => setDialog({ type: 'account', account })}
        onRemove={account => setConfirm({ type: 'account', account })}
        onAddGroup={() => setDialog({ type: 'group' })}
        onEditGroup={group => setDialog({ type: 'group', group })}
        onRemoveGroup={group => setConfirm({ type: 'group', group })}
        onRenameGroup={(group, name) => updateGroup(group.id, { name })}
      />

      <section className="dash-card" aria-labelledby="inv-history-title">
        <header className="dash-card__header">
          <div>
            <h2 id="inv-history-title" className="dash-card__title">Balances over time</h2>
            <HowItWorks summary="What your accounts were worth on each date you updated them.">
              <p>
                Show the totals by type, by account or by group. Each change is split into the money you put in (out of
                your bank accounts to your investing and saving categories since the date before, plus pension from your
                payslips) and growth: the rest
                of the change, from returns and interest, less any withdrawals.
              </p>
              <p>
                An account you didn’t update on a date counts at its balance from before (shown in grey by account).
                Pension from your payslips counts on the next date you update that pension.
                By account and by group, the money put in comes from the transactions linked to each account by its words.
              </p>
            </HowItWorks>
          </div>
        </header>
        <BalanceHistory
          history={history}
          accounts={accounts}
          groups={groups}
          onEdit={entry => setDialog({ type: 'balances', entry })}
          onRemove={p => setConfirm({ type: 'date', date: p.date })}
        />
      </section>

      {!loading && <DepositsWithdrawals
          summary={summary}
          categories={categories}
          onSaveCategories={saveSettings}
          period={period}
          onPeriodChange={setPeriod}
          range={range}
          movements={movements}
          averages={averages}
          onOpenTransactions={onOpenTransactions}
          onLink={(id, terms) => updateAccount(id, { match_terms: terms })}
        />}

      {!loading && (
        <Projections latest={latest} contributions={averages} settings={settings} onSaveSettings={saveSettings} />
      )}

      {!loading && open?.type === 'balances' && (
        <BalanceDialog
          accounts={accounts}
          entry={open.entry}
          today={todayIso(today)}
          existingDates={history.map(p => p.date)}
          onSave={saveBalances}
          onClose={close}
        />
      )}
      {!loading && open?.type === 'account' && (
        <AccountDialog
          account={open.account}
          existingNames={accounts.map(a => a.name)}
          groups={groups}
          onSave={data => (open.account ? updateAccount(open.account.id, data) : createAccount(data))}
          onClose={close}
        />
      )}
      {!loading && open?.type === 'group' && (
        <GroupDialog
          group={open.group}
          accounts={accounts}
          existingNames={groups.map(g => g.name)}
          onSave={data => (open.group ? updateGroup(open.group.id, data) : createGroup(data))}
          onClose={close}
        />
      )}

      <ConfirmationModal
        isOpen={confirm !== null}
        title={CONFIRM[confirm?.type]?.title(confirm) ?? ''}
        message={CONFIRM[confirm?.type]?.message(confirm) ?? ''}
        confirmText={confirm?.type === 'date' ? 'Remove' : 'Delete'}
        onConfirm={async () => {
          const c = confirm;
          setConfirm(null);
          if (c.type === 'account') await removeAccount(c.account.id);
          else if (c.type === 'group') await removeGroup(c.group.id);
          else await removeBalances(c.date);
        }}
        onCancel={() => setConfirm(null)}
      />
    </div>
  );
}
