// A number field that saves when you leave it or press Enter (like MoneyInput).
// Escape puts back the saved value. An empty field saves as null when allowEmpty.
import { useState } from 'react';

const NUMBER = /^-?\d*\.?\d*$/;

const withCommas = (v) => Number(v).toLocaleString('en-GB', { maximumFractionDigits: 10 });

function parseSetting(raw, { min, max, allowEmpty = false, integer = false, grouped = false }) {
  const v = grouped ? raw.replace(/[,\s]/g, '') : raw.trim();
  if (v === '') return allowEmpty ? { ok: true, value: null } : { ok: false };
  if (!NUMBER.test(v) || v === '-' || v === '.') return { ok: false };
  const n = Number(v);
  if (!Number.isFinite(n) || (integer && !Number.isInteger(n))) return { ok: false };
  if ((min !== undefined && n < min) || (max !== undefined && n > max)) return { ok: false };
  return { ok: true, value: n };
}

export default function NumberSetting({
  id, value, onCommit, label, suffix, prefix, placeholder = '—',
  min, max, allowEmpty = false, integer = false, describedBy,
  grouped = false, // show large numbers with commas, and accept them typed
}) {
  const [draft, setDraft] = useState(null); // null while not being edited
  const saved = value === null || value === undefined ? '' : String(value);
  const shown = draft ?? (grouped && saved !== '' ? withCommas(saved) : saved);
  const parsed = draft === null ? { ok: true } : parseSetting(draft, { min, max, allowEmpty, integer, grouped });
  const invalid = !parsed.ok;

  const commit = () => {
    if (draft === null || invalid) return;
    setDraft(null);
    const savedNum = saved === '' ? null : Number(saved);
    if (parsed.value !== savedNum) onCommit(parsed.value);
  };

  return (
    <span className={`money-input pc-number${invalid ? ' money-input--invalid' : ''}`}>
      {prefix && <span className="money-input__prefix" aria-hidden="true">{prefix}</span>}
      <input
        id={id}
        type="text"
        inputMode="decimal"
        autoComplete="off"
        aria-label={label}
        aria-invalid={invalid || undefined}
        aria-describedby={describedBy}
        placeholder={placeholder}
        value={shown}
        onChange={e => setDraft(e.target.value)}
        onBlur={commit}
        onKeyDown={e => {
          if (e.key === 'Enter') { e.preventDefault(); e.currentTarget.blur(); }
          if (e.key === 'Escape') { e.preventDefault(); setDraft(null); }
        }}
      />
      {suffix && <span className="pc-number__suffix" aria-hidden="true">{suffix}</span>}
    </span>
  );
}
