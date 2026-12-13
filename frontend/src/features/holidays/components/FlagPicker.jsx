// A flag chooser you can search by country name.
import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { FLAGS, flagName } from '../holidayUtils';

export default function FlagPicker({ value, onChange, labelledBy }) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const wrapRef = useRef(null);
  const listId = useId();

  const flags = useMemo(() => FLAGS.map(f => ({ flag: f, name: flagName(f) })).sort((a, b) => a.name.localeCompare(b.name)), []);
  const q = query.trim().toLowerCase();
  const shown = q ? flags.filter(f => f.name.toLowerCase().includes(q)) : flags;

  useEffect(() => {
    if (!open) return undefined;
    const onDown = (e) => { if (!wrapRef.current?.contains(e.target)) setOpen(false); };
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, [open]);

  const choose = (flag) => { onChange(flag); setOpen(false); setQuery(''); };

  return (
    <div
      className="flag-picker"
      ref={wrapRef}
      onKeyDown={e => {
        // Escape closes the list without closing the dialog it sits in.
        if (e.key === 'Escape' && open) { e.stopPropagation(); setOpen(false); }
      }}
    >
      <button
        type="button"
        className="flag-picker__button"
        aria-haspopup="true"
        aria-expanded={open}
        aria-labelledby={labelledBy}
        onClick={() => setOpen(o => !o)}
      >
        <span className="flag-picker__flag" aria-hidden="true">{value || '🏳️'}</span>
        <span>{value ? flagName(value) : 'Choose a flag'}</span>
        <span className="flag-picker__caret" aria-hidden="true">▾</span>
      </button>

      {open && (
        <div className="flag-picker__panel">
          <input
            type="search"
            className="import-dialog__control"
            placeholder="Search countries"
            aria-label="Search countries"
            aria-controls={listId}
            value={query}
            onChange={e => setQuery(e.target.value)}
            onKeyDown={e => {
              if (e.key === 'Enter') { e.preventDefault(); if (shown[0]) choose(shown[0].flag); }
            }}
            autoFocus
          />
          <div id={listId} className="flag-picker__grid" role="listbox" aria-label="Flags">
            {shown.map(f => (
              <button
                key={f.flag}
                type="button"
                role="option"
                aria-selected={f.flag === value}
                className="flag-picker__option"
                title={f.name}
                aria-label={f.name}
                onClick={() => choose(f.flag)}
              >
                {f.flag}
              </button>
            ))}
            {shown.length === 0 && <p className="flag-picker__none">No country matches “{query}”.</p>}
          </div>
          {value && (
            <button type="button" className="link-button flag-picker__clear" onClick={() => choose('')}>Remove flag</button>
          )}
        </div>
      )}
    </div>
  );
}
