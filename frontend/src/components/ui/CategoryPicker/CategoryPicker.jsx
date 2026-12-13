// src/components/ui/CategoryPicker/CategoryPicker.jsx
//
// Searchable category combobox used everywhere a category is chosen.
// Options are grouped by parent category; searching for a subcategory (e.g. "pub")
// also shows its parent and sibling subcategories so related choices are one click away.
import { useState, useEffect, useLayoutEffect, useRef, useMemo, useId } from 'react';
import {
  buildCategoryGroups, searchCategoryGroups, flattenGroups, highlightParts,
} from './categorySearch';
import '../../../styles/categoryPicker.css';

function Highlighted({ text, query }) {
  return highlightParts(text, query).map((part, i) =>
    part.match ? <mark key={i} className="cat-picker__mark">{part.text}</mark> : <span key={i}>{part.text}</span>
  );
}

/**
 * @param {Object}   props
 * @param {Array}    props.categories
 * @param {boolean}  [props.multiple]          multi-select with chips; value is a comma-separated string
 * @param {string}   props.value               selected value (single) or comma-separated values (multiple)
 * @param {Function} props.onChange            called with the new value string
 * @param {'id'|'name'} [props.valueType]
 * @param {boolean}  [props.includeDirect]     offer "(Direct)" options (name mode)
 * @param {string|null} [props.uncategorizedValue]  null hides the Uncategorized option
 * @param {string}   [props.parentTag]         tag for a parent with subcategories ("All", "General")
 * @param {string}   [props.placeholder]       shown when nothing is selected
 * @param {string}   [props.ariaLabel]
 * @param {boolean}  [props.disabled]
 * @param {boolean}  [props.compact]           smaller control for table rows
 * @param {string}   [props.className]         extra class for the control (e.g. form-inline-input)
 * @param {Object}   [props.style]             style for the outer wrapper
 * @param {string}   [props.id]                id for the input (for <label htmlFor>)
 * @param {boolean}  [props.autoFocus]         focus (and so open) the picker when it mounts
 * @param {Function} [props.onDismiss]         called when the menu closes without a pick
 *                                             (Escape, Tab, or a click outside)
 */
export default function CategoryPicker({
  categories = [],
  multiple = false,
  value,
  onChange,
  valueType = 'id',
  includeDirect = false,
  uncategorizedValue = '',
  parentTag = 'All',
  placeholder,
  ariaLabel = 'Category',
  disabled = false,
  compact = false,
  className = '',
  style,
  id,
  autoFocus = false,
  onDismiss,
}) {
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const [alignRight, setAlignRight] = useState(false);
  const rootRef = useRef(null);
  const inputRef = useRef(null);
  const menuRef = useRef(null);
  const listId = useId();

  const groups = useMemo(
    () => buildCategoryGroups(categories, { valueType, includeDirect, uncategorizedValue, parentTag }),
    [categories, valueType, includeDirect, uncategorizedValue, parentTag],
  );
  const allOptions = useMemo(() => flattenGroups(groups), [groups]);
  const visibleGroups = useMemo(() => searchCategoryGroups(groups, query), [groups, query]);
  const visibleOptions = useMemo(() => flattenGroups(visibleGroups), [visibleGroups]);
  const matchedOptions = visibleOptions.filter(o => o.matched);

  const selected = multiple
    ? (value ? String(value).split(',').filter(Boolean) : [])
    : [String(value ?? '')];
  const isSelected = (v) => selected.includes(v);
  const optionFor = (v) => allOptions.find(o => o.value === v);

  const singleOption = !multiple ? optionFor(selected[0]) : null;
  const singleLabel = singleOption?.label ?? (selected[0] ? selected[0] : (placeholder ?? '❓ Uncategorized'));

  const close = () => { setOpen(false); setQuery(''); setActiveIndex(-1); };

  // The outside-click listener is registered once, so it reads the latest onDismiss from a ref.
  const onDismissRef = useRef(onDismiss);
  useEffect(() => { onDismissRef.current = onDismiss; }, [onDismiss]);
  const dismiss = () => { close(); onDismissRef.current?.(); };

  useEffect(() => {
    if (autoFocus) inputRef.current?.focus();
  }, [autoFocus]);

  useEffect(() => {
    const handler = (e) => {
      if (rootRef.current && !rootRef.current.contains(e.target)) {
        setOpen(false); setQuery(''); setActiveIndex(-1);
        onDismissRef.current?.();
      }
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, []);

  // Keep the menu on screen: if it would overflow the right edge, anchor it to the right.
  useLayoutEffect(() => {
    if (!open || !menuRef.current || !rootRef.current) return;
    const rootRect = rootRef.current.getBoundingClientRect();
    const menuWidth = menuRef.current.offsetWidth;
    setAlignRight(rootRect.left + menuWidth > window.innerWidth - 8 && rootRect.right - menuWidth >= 8);
  }, [open, visibleGroups]);

  // Scroll the keyboard-active option into view.
  useEffect(() => {
    if (activeIndex < 0 || !menuRef.current) return;
    const el = menuRef.current.querySelector(`[data-index="${activeIndex}"]`);
    el?.scrollIntoView?.({ block: 'nearest' });
  }, [activeIndex]);

  const pick = (optValue) => {
    if (multiple) {
      const next = isSelected(optValue) ? selected.filter(v => v !== optValue) : [...selected, optValue];
      onChange(next.join(','));
      setQuery('');
      setActiveIndex(-1);
      inputRef.current?.focus();
    } else {
      onChange(optValue);
      close();
      inputRef.current?.blur();
    }
  };

  const remove = (optValue) => onChange(selected.filter(v => v !== optValue).join(','));

  const handleKeyDown = (e) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      if (!open) { setOpen(true); return; }
      const n = visibleOptions.length;
      if (n === 0) return;
      setActiveIndex(i => {
        if (i < 0) {
          // Start from the first direct match when searching, otherwise the top.
          const first = matchedOptions.length ? visibleOptions.indexOf(matchedOptions[0]) : 0;
          return e.key === 'ArrowDown' ? first : n - 1;
        }
        return e.key === 'ArrowDown' ? (i + 1) % n : (i - 1 + n) % n;
      });
    } else if (e.key === 'Enter') {
      if (!open) return;
      if (activeIndex >= 0 && visibleOptions[activeIndex]) {
        e.preventDefault();
        pick(visibleOptions[activeIndex].value);
      } else if (matchedOptions.length === 1) {
        e.preventDefault();
        pick(matchedOptions[0].value);
      } else {
        e.preventDefault();
      }
    } else if (e.key === 'Escape') {
      if (open) { e.preventDefault(); dismiss(); }
    } else if (e.key === 'Tab') {
      dismiss();
    } else if (e.key === 'Backspace' && multiple && !query && selected.length) {
      remove(selected[selected.length - 1]);
    }
  };

  const handleInput = (e) => {
    setQuery(e.target.value);
    setActiveIndex(-1);
    setOpen(true);
  };

  const optionId = (i) => `${listId}-opt-${i}`;

  const renderOption = (opt, related) => {
    const i = visibleOptions.indexOf(opt);
    const classes = [
      'cat-picker__option',
      `cat-picker__option--${opt.kind}`,
      related && 'cat-picker__option--related',
      i === activeIndex && 'cat-picker__option--active',
      isSelected(opt.value) && 'cat-picker__option--selected',
    ].filter(Boolean).join(' ');

    return (
      <li
        key={`${opt.kind}-${opt.value}`}
        id={optionId(i)}
        data-index={i}
        role="option"
        aria-label={opt.label}
        aria-selected={isSelected(opt.value)}
        className={classes}
        onMouseDown={e => { e.preventDefault(); pick(opt.value); }}
        onMouseMove={() => { if (activeIndex !== i) setActiveIndex(i); }}
      >
        <span className="cat-picker__icon" aria-hidden="true">{opt.icon}</span>
        <span className="cat-picker__name"><Highlighted text={opt.name} query={query} /></span>
        {opt.tag && <span className="cat-picker__tag">{opt.tag}</span>}
        {isSelected(opt.value) && <span className="cat-picker__check" aria-hidden="true">✓</span>}
      </li>
    );
  };

  const menu = open && (
    <ul
      ref={menuRef}
      id={listId}
      role="listbox"
      aria-label={ariaLabel}
      aria-multiselectable={multiple || undefined}
      className={`cat-picker__menu${alignRight ? ' cat-picker__menu--right' : ''}`}
    >
      {visibleGroups.length === 0 && (
        <li className="cat-picker__empty" role="presentation">No categories match “{query}”</li>
      )}
      {visibleGroups.map(group => {
        const parentMatched = group.parents.some(p => p.matched);
        const firstRelated = query && !parentMatched && group.subs.some(s => s.matched)
          ? group.subs.findIndex(s => !s.matched)
          : -1;
        return (
          <li key={group.key} role="presentation" className="cat-picker__group">
            <ul role="group" aria-label={group.name} className="cat-picker__group-list">
              {group.parents.map(opt => renderOption(opt, false))}
              {group.subs.map((opt, si) => [
                si === firstRelated && (
                  <li key="related-label" role="presentation" className="cat-picker__related-label">
                    More in {group.name}
                  </li>
                ),
                renderOption(opt, Boolean(query) && !opt.matched && !parentMatched),
              ])}
            </ul>
          </li>
        );
      })}
    </ul>
  );

  const comboProps = {
    ref: inputRef,
    id,
    type: 'text',
    role: 'combobox',
    'aria-label': ariaLabel,
    'aria-expanded': open,
    'aria-controls': open ? listId : undefined,
    'aria-autocomplete': 'list',
    'aria-activedescendant': open && activeIndex >= 0 ? optionId(activeIndex) : undefined,
    autoComplete: 'off',
    disabled,
    onKeyDown: handleKeyDown,
    onChange: handleInput,
  };

  return (
    <div ref={rootRef} className={`cat-picker${compact ? ' cat-picker--compact' : ''}`} style={style}>
      {multiple ? (
        <div
          className={`cat-picker__control ${className}`.trim()}
          onMouseDown={e => {
            if (e.target === inputRef.current) return;
            e.preventDefault();
            inputRef.current?.focus();
            setOpen(true);
          }}
        >
          {selected.map(val => (
            <span key={val} className="cat-picker__chip">
              {optionFor(val)?.chipLabel ?? val}
              <button
                type="button"
                className="cat-picker__chip-remove"
                aria-label={`Remove ${optionFor(val)?.name ?? val}`}
                onMouseDown={e => { e.preventDefault(); e.stopPropagation(); remove(val); }}
              >×</button>
            </span>
          ))}
          <input
            {...comboProps}
            className="cat-picker__chip-input"
            value={query}
            onFocus={() => setOpen(true)}
            placeholder={selected.length === 0 ? (placeholder ?? 'All Categories') : 'Add…'}
          />
        </div>
      ) : (
        <div className="cat-picker__single">
          <input
            {...comboProps}
            className={`cat-picker__input ${className}`.trim()}
            title={singleOption?.kind === 'sub' ? singleOption.chipLabel : singleLabel}
            value={open ? query : singleLabel}
            placeholder={open ? 'Search categories…' : placeholder}
            onFocus={() => { setOpen(true); setQuery(''); }}
            onClick={() => setOpen(true)}
          />
          <span className="cat-picker__caret" aria-hidden="true">▾</span>
        </div>
      )}
      {menu}
    </div>
  );
}
