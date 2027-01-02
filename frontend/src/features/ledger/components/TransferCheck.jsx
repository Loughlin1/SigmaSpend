// src/features/ledger/components/TransferCheck.jsx
//
// Every transfer that doesn't add up, across your whole history, grouped by why. Nothing changes
// until you confirm a pair. Shown in place of the transactions table.
import { useEffect, useRef, useState } from 'react';
import { transfersApi } from '../../../api/client';
import { formatLedgerDate, formatMoney } from '../utils/ledgerFormat';
import '../../../styles/transferCheck.css';

const days = (n) => `${n} day${n === 1 ? '' : 's'}`;
const count = (n) => n.toLocaleString('en-GB');
const monthName = (month) => new Date(`${month}-01T00:00`).toLocaleDateString('en-GB', { month: 'long', year: 'numeric' });
const list = new Intl.ListFormat('en-GB', { type: 'disjunction' });

const WHY = {
  elsewhere: (s) => {
    const filed = s.file_ids.includes(s.money_out.id) ? s.money_out : s.money_in;
    return filed.category_name
      ? `“${filed.description}” is filed under ${filed.category_name}, not as a transfer.`
      : `“${filed.description}” has no category.`;
  },
  savings: () => 'One side is filed under a savings category, which is matched separately. File both the same way.',
  late: (s) => `They’re ${days(s.days)} apart, too far to match by themselves.`,
  amount: (s) => `The amounts differ by ${formatMoney(s.difference)}. If that’s a fee, link them and only the difference counts.`,
  unfiled: () => null,
};

function Side({ side, onOpen, sign = '' }) {
  return (
    <span className="tc-side">
      <button type="button" className="tx-link-btn" onClick={() => onOpen(side.id)}>{side.description}</button>
      <span className="tc-side__amount">{sign}{formatMoney(side.amount)}</span>
      <span className="tc-side__meta">
        {[formatLedgerDate(side.date).short, side.account_name, side.category_name ?? 'Uncategorised'].filter(Boolean).join(' · ')}
      </span>
    </span>
  );
}

function Section({ title, total, hint, children }) {
  if (!total) return null;
  return (
    <section className="tc-section" aria-label={title}>
      <h3>{title} <span className="tc-count">{count(total)}</span></h3>
      <p className="tc-hint">{hint}</p>
      {children}
    </section>
  );
}

export default function TransferCheck({
  onOpen,   // (id) => open a transaction
  onFile,   // async (ids, categoryId) => void; throws on failure
  onLink,   // async (outId, inId) => void; throws on failure
  onClose,
  version = 0, // look again when this changes
}) {
  const [found, setFound] = useState(null);
  const [failed, setFailed] = useState('');
  const [busy, setBusy] = useState(false);
  const heading = useRef(null);

  useEffect(() => { heading.current?.focus(); }, []);

  useEffect(() => {
    let cancelled = false;
    transfersApi.check()
      .then(result => { if (!cancelled) { setFound(result); setFailed(''); } })
      .catch(err => {
        if (cancelled) return;
        console.error('Failed checking transfers', err);
        setFailed('Couldn’t check your transfers. Check the backend is running.');
      });
    return () => { cancelled = true; };
  }, [version]);

  const act = async (change) => {
    setBusy(true);
    setFailed('');
    try {
      await change();
    } catch (err) {
      const detail = err?.response?.data?.detail;
      setFailed(typeof detail === 'string' ? detail : 'Couldn’t save that. Check the backend is running.');
    } finally {
      setBusy(false);
    }
  };

  const action = (s) => {
    if (s.reason === 'savings') return null;
    const names = `${s.money_out.description} and ${s.money_in.description}`;
    if (!s.file_ids.length) {
      return (
        <button type="button" className="inlineButton" disabled={busy} aria-label={`Link ${names}`}
          onClick={() => act(() => onLink(s.money_out.id, s.money_in.id))}>
          Link them
        </button>
      );
    }
    if (s.category_id == null) return null;
    return (
      <button type="button" className="inlineButton" disabled={busy} aria-label={`Match ${names}`}
        onClick={() => act(() => onFile(s.file_ids, s.category_id))}>
        {s.reason === 'unfiled' ? 'It’s a transfer' : 'Match'}
      </button>
    );
  };

  const pairs = (suggestions) => (
    <ul className="tc-pairs">
      {suggestions.map(s => (
        <li key={`${s.money_out.id}-${s.money_in.id}`}>
          <div className="tc-pair">
            <Side side={s.money_out} onOpen={onOpen} />
            <span className="tc-arrow" aria-label="to">→</span>
            <Side side={s.money_in} onOpen={onOpen} sign="+" />
          </div>
          {WHY[s.reason]?.(s) && <p className="tc-why">{WHY[s.reason](s)}</p>}
          <div className="tc-action">{action(s)}</div>
        </li>
      ))}
    </ul>
  );

  const missing = found?.missing ?? [];
  const missingTotal = missing.reduce((n, g) => n + g.transfers.length, 0);
  const accounts = [...new Set(missing.map(g => g.account_id))]
    .map(id => missing.filter(g => g.account_id === id));
  const problems = found ? found.suggestions.length + found.unfiled.length + missingTotal + found.uncertain.length : 0;

  return (
    <div className="tc" aria-busy={busy || !found}>
      <div className="tc-head">
        <div>
          <h2 ref={heading} tabIndex={-1}>Transfer check</h2>
          {found && (
            <p className="tc-hint">
              {count(found.matched)} {found.matched === 1 ? 'transfer' : 'transfers'} between your accounts matched, in all your transactions.
            </p>
          )}
        </div>
        <button type="button" className="inlineButton" onClick={onClose}>Back to transactions</button>
      </div>

      {failed && <p className="errorText" role="alert">{failed}</p>}
      {!found && !failed && <p className="tc-hint">Checking…</p>}
      {found && problems === 0 && <p className="tc-clear">Nothing stands out. Every transfer has its other side.</p>}

      {found && (
        <>
          <Section title="Probably the other side" total={found.suggestions.length}
            hint="Each transfer here has a likely other side that didn’t match by itself. Until it does, it counts as income or spending.">
            {pairs(found.suggestions)}
          </Section>

          <Section title="Might be transfers" total={found.unfiled.length}
            hint={found.category_id == null
              ? 'The same amount left one account and reached another within 5 days. Add a category called “Transfers” to file them under.'
              : 'The same amount left one account and reached another within 5 days, but neither is filed as a transfer. If one isn’t, give it a category and it won’t be listed.'}>
            {pairs(found.unfiled)}
          </Section>

          <Section title="No other side found" total={missingTotal}
            hint="Nothing like the other side is in your transactions. The other account may not be imported, a statement may be missing, or it may not be a transfer.">
            {accounts.map(groups => (
              <details key={groups[0].account_id} className="tc-account" open={accounts.length === 1 || undefined}>
                <summary>
                  {groups[0].account_name ?? 'Unknown account'}{' '}
                  <span className="tc-count">{count(groups.reduce((n, g) => n + g.transfers.length, 0))}</span>
                </summary>
                {groups.map(g => (
                  <div key={g.month} className="tc-month">
                    <h4>{monthName(g.month)}</h4>
                    {g.quiet_accounts.length > 0 && (
                      <p className="tc-why">There’s nothing from {list.format(g.quiet_accounts)} this month, so a statement may be missing.</p>
                    )}
                    <ul>
                      {g.transfers.map(t => <li key={t.id}><Side side={t} onOpen={onOpen} sign={t.is_income ? '+' : ''} /></li>)}
                    </ul>
                  </div>
                ))}
              </details>
            ))}
          </Section>

          <Section title="Could have matched differently" total={found.uncertain.length}
            hint="These are matched, but another transfer of the same amount was close by. Your totals are right either way, unless one of them isn’t really a transfer.">
            <ul className="tc-pairs">
              {found.uncertain.map(u => (
                <li key={u.money_out.id}>
                  <div className="tc-pair">
                    <Side side={u.money_out} onOpen={onOpen} />
                    <span className="tc-arrow" aria-label="to">→</span>
                    <Side side={u.money_in} onOpen={onOpen} sign="+" />
                  </div>
                  <div className="tc-why">
                    Could also be:
                    <ul>{u.others.map(o => <li key={o.id}><Side side={o} onOpen={onOpen} /></li>)}</ul>
                  </div>
                </li>
              ))}
            </ul>
          </Section>
        </>
      )}
    </div>
  );
}
