// A £ amount field that saves when you leave it or press Enter, not on every keystroke.
// Escape puts back the saved value. An empty field saves as '' (no amount).
import { useState } from 'react';

const isValid = (v) => v === '' || (/^\d*\.?\d{0,2}$/.test(v) && Number(v) >= 0);

export default function MoneyInput({ value, onCommit, label, id, placeholder = '—', className = '', autoFocus = false, onDone, describedBy }) {
  const [draft, setDraft] = useState(null); // null while not being edited
  const saved = value === null || value === undefined ? '' : String(value);
  const shown = draft ?? saved;
  const invalid = draft !== null && !isValid(draft.trim());

  const commit = () => {
    if (draft === null) { onDone?.(); return; }
    const next = draft.trim();
    if (!isValid(next)) return;
    setDraft(null);
    if (next !== saved && !(next !== '' && saved !== '' && Number(next) === Number(saved))) onCommit(next);
    onDone?.();
  };

  return (
    <span className={`money-input${invalid ? ' money-input--invalid' : ''} ${className}`}>
      <span className="money-input__prefix" aria-hidden="true">£</span>
      <input
        id={id}
        type="text"
        inputMode="decimal"
        autoComplete="off"
        autoFocus={autoFocus}
        aria-label={label}
        aria-invalid={invalid || undefined}
        aria-describedby={describedBy}
        placeholder={placeholder}
        value={shown}
        onChange={e => setDraft(e.target.value)}
        onBlur={commit}
        onKeyDown={e => {
          if (e.key === 'Enter') { e.preventDefault(); e.currentTarget.blur(); }
          if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); setDraft(null); onDone?.(); }
        }}
      />
    </span>
  );
}
