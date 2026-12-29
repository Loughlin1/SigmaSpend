// Homes saved to compare, side by side on today's money and mortgage choices.
import { useId, useState } from 'react';
import FormDialog from '../../../components/ui/FormDialog';
import { formatGBP } from '../../dashboard/utils/dashboard';
import { NATIONS, homeFigures, homeSnapshot, homeVerdict } from '../propertyMath';

const MOST = 3;
const VERDICTS = {
  ok: ['✓', 'Within reach'], near: ['!', 'A stretch'], no: ['✕', 'Out of reach'], unknown: ['', '—'],
};

export function SaveHome({ p, price, onSave }) {
  const id = useId();
  const [name, setName] = useState(null); // null while the dialog is closed
  const [error, setError] = useState(null);
  const homes = p.homes ?? [];
  const opened = homes.find(h => h.name === p.home_name);
  const now = opened && homeSnapshot(opened.name, price, p);
  const changed = opened && Object.keys(now).some(k => now[k] !== opened[k]);
  const close = () => { setName(null); setError(null); };
  const submit = () => {
    const clean = name.trim();
    if (!clean) { setError('Give this home a name, e.g. its street.'); return; }
    if (homes.some(h => h.name.toLowerCase() === clean.toLowerCase())) { setError('You’ve already saved a home with that name.'); return; }
    onSave({ homes: [...homes, homeSnapshot(clean, price, p)], home_name: clean, price });
    close();
  };

  return (
    <div className="prop-save">
      {changed && (
        <button type="button" className="inlineButton" onClick={() => onSave({ homes: homes.map(h => (h === opened ? now : h)) })}>
          Update {opened.name}
        </button>
      )}
      {homes.length < MOST
        ? <button type="button" className="inlineButton" onClick={() => setName('')}>{opened ? '+ Save as another home' : '+ Save this home to compare'}</button>
        : <p className="pc-field__hint">You’re comparing {MOST} homes, the most you can.{!opened && ' Remove one to save this.'}</p>}
      {name !== null && (
        <FormDialog title={`Save the home at ${formatGBP(price)}`} submitLabel="Save home" onClose={close} onSubmit={submit} error={error}>
          <div className="import-dialog__field">
            <label htmlFor={id} className="import-dialog__label">Name</label>
            <input id={id} className="import-dialog__control" type="text" maxLength={80} autoComplete="off" value={name}
              onChange={e => setName(e.target.value)} placeholder="e.g. Flat by the park" />
          </div>
          <p className="pay-dialog__hint">Keeps its price, nation, bills, upkeep and repairs. Your savings, pay and mortgage choices apply to every home.</p>
        </FormDialog>
      )}
    </div>
  );
}

export default function CompareHomes({ p, people, otherSpending, onSave }) {
  const homes = p.homes.map(saved => {
    const plan = { ...p, ...saved };
    const home = homeFigures(saved.price, plan, people);
    return { saved, home, verdict: homeVerdict(home, plan, people, otherSpending) };
  });
  const open = (saved) => {
    const fields = { ...saved };
    delete fields.name;
    onSave({ ...fields, home_name: saved.name });
  };
  const remove = (saved) => onSave({
    homes: homes.length > 1 ? p.homes.filter(h => h !== saved) : null,
    ...(p.home_name === saved.name && { home_name: null }),
  });
  const rows = [
    ['Verdict', ({ verdict }) => {
      const [icon, text] = VERDICTS[verdict.status];
      return <><span aria-hidden="true">{icon} </span>{text}</>;
    }],
    ['Price', ({ home }) => formatGBP(home.price)],
    ['Where', ({ saved }) => NATIONS.find(n => n.key === saved.nation).label],
    ['Deposit', ({ home }) => formatGBP(home.deposit)],
    ['Purchase tax', ({ home }) => formatGBP(home.buying.tax)],
    ['Total up front', ({ home }) => formatGBP(home.upfront)],
    ['Mortgage a month', ({ home }) => formatGBP(home.payment)],
    ['Bills and upkeep a month', ({ home }) => formatGBP(home.owning.total)],
    ['Total a month', ({ home }) => <strong>{formatGBP(home.monthly)}</strong>],
    ['Left after your spending', ({ verdict }) => (verdict.left === null ? '—'
      : <span className={verdict.left < 0 ? 'pay-down' : undefined}>{formatGBP(verdict.left)}</span>)],
  ];

  return (
    <section className="dash-card" aria-labelledby="prop-compare-title">
      <h2 id="prop-compare-title" className="dash-card__title">Compare homes</h2>
      <p className="dash-card__subtitle">
        Each uses the savings, pay and mortgage choices on this page.
        {homes.length === 1 && ' Change the price above and save another to compare.'}
      </p>
      <div className="pay-table-wrap">
        <table className="pay-table prop-compare">
          <caption className="pay-sr-only">Saved homes side by side</caption>
          <thead>
            <tr><td />{homes.map(({ saved }) => <th key={saved.name} scope="col" className="num">{saved.name}{saved.name === p.home_name && <span className="pay-table__tag">Open</span>}</th>)}</tr>
          </thead>
          <tbody>
            {rows.map(([label, show]) => (
              <tr key={label}>
                <th scope="row">{label}</th>
                {homes.map(h => <td key={h.saved.name} className="num">{show(h)}</td>)}
              </tr>
            ))}
            <tr>
              <th scope="row"><span className="pay-sr-only">Actions</span></th>
              {homes.map(({ saved }) => (
                <td key={saved.name} className="num prop-compare__actions">
                  <button type="button" className="inlineButton" aria-label={`Open ${saved.name}`} onClick={() => open(saved)}>Open</button>
                  <button type="button" className="inlineButton pay-table__remove" aria-label={`Remove ${saved.name}`}
                    onClick={() => remove(saved)}>Remove</button>
                </td>
              ))}
            </tr>
          </tbody>
        </table>
      </div>
    </section>
  );
}
