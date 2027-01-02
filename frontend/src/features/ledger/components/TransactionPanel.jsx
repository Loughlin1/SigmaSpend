// src/features/ledger/components/TransactionPanel.jsx
//
// One side panel for a transaction: view it, edit it, or add a new one.
//   view   — everything about the transaction, with ‹ › to step through the page
//   edit   — every field editable, including the holiday (for any category)
//   create — the same form, empty
// The parent owns which transaction is open and in which mode; this component owns
// the form while editing.
import { useEffect, useId, useRef, useState } from 'react';
import CategoryPicker from '../../../components/ui/CategoryPicker/CategoryPicker';
import NearbyTransactions from './NearbyTransactions';
import PurchaseSearchLinks from './PurchaseSearchLinks';
import RuleBuilder from './RuleBuilder';
import SimilarTransactions from './SimilarTransactions';
import { PaidBack, SplitParts } from './SplitDetails';
import SplitEditor from './SplitEditor';
import TransactionFlags from './TransactionFlags';
import TransferMatch from './TransferMatch';
import useRulePreview from '../hooks/useRulePreview';
import { getCategoryDisplay } from '../../../utils/formatters';
import { formatLedgerDate, formatMoney, parseLedgerDate, toIsoDate } from '../utils/ledgerFormat';
import { emptyRule, ruleProblem, suggestRuleKeyword } from '../utils/ruleKeyword';
import { partsFromExpense, partsPayload, splitProblem, withAmount, withType } from '../utils/splits';
import '../../../styles/transactionPanel.css';

const todayIso = () => toIsoDate(new Date());

function formFromExpense(expense, defaults = {}) {
  if (!expense) {
    return {
      description: '', amount: '', is_income: false, date: todayIso(),
      account_id: defaults.account_id ?? '', category_id: '', holiday_id: '', notes: '', splits: [],
    };
  }
  const date = parseLedgerDate(expense.date);
  return {
    description: expense.description ?? '',
    amount: expense.amount != null ? String(expense.amount) : '',
    is_income: !!expense.is_income,
    date: date ? toIsoDate(date) : '',
    account_id: expense.account_id != null ? String(expense.account_id) : '',
    category_id: expense.category_id != null ? String(expense.category_id) : '',
    holiday_id: expense.holiday_id != null ? String(expense.holiday_id) : '',
    notes: expense.notes ?? '',
    splits: partsFromExpense(expense),
  };
}

function validate(form) {
  const errors = {};
  if (!form.description.trim()) errors.description = 'Add a description';
  const amount = Number(form.amount);
  if (form.amount === '' || Number.isNaN(amount) || amount <= 0) errors.amount = 'Enter an amount above zero';
  if (!form.date) errors.date = 'Pick a date';
  if (!form.account_id) errors.account_id = 'Choose an account';
  if (splitProblem(form.amount, form.splits, formatMoney)) errors.splits = 'The parts don’t add up';
  return errors;
}

// The holiday whose dates cover a given date, if any.
function holidayOn(holidays, date) {
  if (!date) return null;
  return holidays.find(h => {
    const start = parseLedgerDate(h.start_date);
    const end = parseLedgerDate(h.end_date);
    return start && end && date >= start && date <= end;
  }) || null;
}

const isTyping = (el) => el && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName));

export default function TransactionPanel({
  mode = 'view',
  expense = null,
  categories = [],
  accountNameMap = {},
  holidays = [],
  position = null,          // e.g. { index: 2, total: 25 }
  onPrev,
  onNext,
  onEdit,
  onCancelEdit,
  onClose,
  onSave,                   // async (payload, { rule }) => void; throws on failure
  onAddHoliday,             // async (expense, holiday) => void; throws on failure
  onAnswerFlag,             // async (flag, fine) => void; throws on failure
  onFileTransfer,           // async (fileId, categoryId) => void; throws on failure
  onMoveCategory,           // async (expense, categoryId) => void; throws on failure
  startWithRule = false,
  onOpenTransaction,        // open another transaction (from "More like this")
  onOpenLinked,             // (id) => open the transaction at the other end of a payback
  back = null,              // { label, onClick }: return to the transaction this was opened from
  onSeeAll,                 // (searchTerm) => show all matches on the Transactions page    // open the edit form with "Make a rule" already ticked
  onDelete,                 // async (id) => void
  savedMessage = '',
}) {
  const editing = mode === 'edit' || mode === 'create';
  const titleId = useId();
  const panelRef = useRef(null);

  // Fixed for the life of this form: the parent re-mounts the panel (via key) when the
  // transaction or mode changes. With a single account, new transactions default to it.
  const [initial] = useState(() => {
    const accountIds = Object.keys(accountNameMap);
    return formFromExpense(mode === 'create' ? null : expense, { account_id: accountIds.length === 1 ? accountIds[0] : '' });
  });
  const [form, setForm] = useState(initial);
  const [touched, setTouched] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [addingHoliday, setAddingHoliday] = useState(''); // '' | 'saving' | 'failed'
  const [rule, setRule] = useState(() => (
    startWithRule && expense
      ? { ...emptyRule(), on: true, keyword: suggestRuleKeyword(expense.description || '') }
      : emptyRule()
  ));

  const [confirm, setConfirm] = useState(null); // 'discard' | 'delete' | null

  const rulePreviewState = useRulePreview(rule, form.category_id);
  const rulePreview = rulePreviewState.data;
  const formChanged = editing && JSON.stringify(form) !== JSON.stringify(initial);
  const dirty = formChanged || (editing && rule.on);
  const ruleError = editing ? ruleProblem(rule, form.category_id, rulePreview) : '';
  const errors = validate(form);
  // A rule files a transaction under one category, so it doesn't go with a split.
  const changeSplit = (next) => {
    setForm(next);
    if (next.splits.length) setRule(emptyRule());
  };
  const set = (key) => (value) => setForm(f => ({ ...f, [key]: value }));

  // Move focus into the panel when it opens or changes mode.
  useEffect(() => {
    const target = editing
      ? panelRef.current?.querySelector('[data-autofocus]')
      : panelRef.current?.querySelector('.tx-panel__close');
    target?.focus();
  }, [editing, expense?.id]);

  const requestClose = () => {
    if (dirty) { setConfirm('discard'); return; }
    onClose();
  };
  const requestCancelEdit = () => {
    if (dirty) { setConfirm('discard'); return; }
    (mode === 'create' ? onClose : onCancelEdit)();
  };

  const submit = async (e) => {
    e?.preventDefault();
    setTouched(true);
    if (Object.keys(errors).length || ruleError) return;
    setSaving(true);
    setError('');
    try {
      await onSave({
        account_id: Number(form.account_id),
        date: form.date,
        amount: Math.abs(parseFloat(form.amount)),
        is_income: form.is_income,
        description: form.description.trim(),
        notes: form.notes.trim() || null,
        category_id: form.category_id ? Number(form.category_id) : null,
        holiday_id: form.holiday_id ? Number(form.holiday_id) : null,
        ...(form.splits.length || initial.splits.length ? { splits: partsPayload(form.splits) } : {}),
      }, {
        rule: rule.on ? {
          keyword: rule.keyword.trim().toLowerCase(),
          match_field: rule.match_field,
          category_id: Number(form.category_id),
          apply_to_uncategorised: rule.apply && (rulePreview?.uncategorised_count ?? 0) > 0,
        } : null,
      });
    } catch (err) {
      const detail = err?.response?.data?.detail;
      setError(typeof detail === 'string' ? detail : 'Couldn’t save. Check the backend is running and try again.');
      setSaving(false);
    }
  };

  const addSuggestedHoliday = async (holiday) => {
    setAddingHoliday('saving');
    try {
      await onAddHoliday(expense, holiday);
      setAddingHoliday('');
    } catch {
      setAddingHoliday('failed');
    }
  };

  const confirmDelete = async () => {
    setSaving(true);
    try {
      await onDelete(expense.id);
    } catch {
      setError('Couldn’t delete this transaction.');
      setSaving(false);
      setConfirm(null);
    }
  };

  // Keyboard: Escape closes (or asks first), ⌘/Ctrl+Enter saves, ←/→ or J/K step in view mode.
  useEffect(() => {
    const onKey = (e) => {
      if (e.defaultPrevented) return; // e.g. a picker closing its own menu
      if (e.key === 'Escape') {
        e.preventDefault();
        if (confirm) setConfirm(null);
        else if (editing) requestCancelEdit();
        else onClose();
        return;
      }
      if (editing && e.key === 'Enter' && (e.metaKey || e.ctrlKey)) { e.preventDefault(); submit(); return; }
      if (!editing && !confirm && !isTyping(document.activeElement)) {
        if ((e.key === 'ArrowLeft' || e.key === 'k') && onPrev) { e.preventDefault(); onPrev(); }
        if ((e.key === 'ArrowRight' || e.key === 'j') && onNext) { e.preventDefault(); onNext(); }
        if (e.key === 'e' && onEdit) { e.preventDefault(); onEdit(); }
      }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  });

  // A payback (one linked part) shows the category and holiday of the purchase it is for.
  const partCount = expense?.splits?.length ?? 0;
  const shown = partCount === 1 ? expense.splits[0] : expense;
  const shownCategoryId = shown?.category_id;
  const holidayName = shown?.holiday_name;
  const category = getCategoryDisplay(editing ? Number(form.category_id) || null : shownCategoryId, categories);
  const categoryPath = expense?.category_metadata?.full_path;
  const formDate = form.date ? parseLedgerDate(form.date) : null;
  const suggested = editing && !form.splits.length && !form.holiday_id ? holidayOn(holidays, formDate) : null;
  const viewSuggested = !editing && expense && !expense.splits?.length && !expense.holiday_id ? holidayOn(holidays, parseLedgerDate(expense.date)) : null;
  const assignedHoliday = shown?.holiday_id ? holidays.find(h => h.id === shown.holiday_id) : null;
  const fid = (key) => `${titleId}-${key}`;
  const showError = (key) => touched && !!errors[key];
  const fieldError = (key) => showError(key)
    ? <span id={fid(`${key}-error`)} className="tx-field__error">{errors[key]}</span>
    : null;
  const errorProps = (key) => ({
    id: fid(key),
    'aria-invalid': showError(key),
    'aria-describedby': showError(key) ? fid(`${key}-error`) : undefined,
  });

  const title = mode === 'create' ? 'New transaction' : mode === 'edit' ? 'Edit transaction' : 'Transaction';

  return (
    <>
      <div className="tx-panel__backdrop" onMouseDown={requestClose} />
      <aside
        ref={panelRef}
        className={`tx-panel${editing ? ' tx-panel--editing' : ''}`}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
      >
        <header className="tx-panel__bar">
          <span id={titleId} className="tx-panel__label">{title}</span>
          {!editing && position && (
            <div className="tx-panel__nav" role="group" aria-label="Move between transactions">
              <button type="button" onClick={onPrev} disabled={!onPrev} aria-label="Previous transaction" title="Previous (←)">‹</button>
              <span className="tx-panel__pos">{position.index + 1} of {position.total}</span>
              <button type="button" onClick={onNext} disabled={!onNext} aria-label="Next transaction" title="Next (→)">›</button>
            </div>
          )}
          <button type="button" className="tx-panel__close" onClick={requestClose} aria-label="Close panel">×</button>
        </header>

        {confirm === 'discard' && (
          <div className="tx-panel__confirm" role="alertdialog" aria-label="Discard changes?">
            <span>Discard your changes?</span>
            <button type="button" className="inlineButton" onClick={() => setConfirm(null)}>Keep editing</button>
            <button
              type="button"
              className="button tx-button--danger"
              onClick={() => { setConfirm(null); (mode === 'edit' ? onCancelEdit : onClose)(); }}
            >Discard</button>
          </div>
        )}

        {!editing && expense && (
          <div className="tx-panel__body">
            {back && (
              <button type="button" className="tx-link-btn tx-panel__back" onClick={back.onClick}>← Back to {back.label}</button>
            )}
            <section className="tx-hero">
              <h2 className="tx-hero__title">{expense.description}</h2>
              <div className={`tx-hero__amount${expense.is_income ? ' tx-hero__amount--income' : ''}`}>
                {expense.is_income ? '+' : ''}{formatMoney(expense.amount)}
              </div>
              <div className="tx-hero__meta">
                <span>{expense.is_income ? 'Income' : 'Spending'}</span>
                <span aria-hidden="true">·</span>
                <span>{formatLedgerDate(expense.date).full}</span>
              </div>
              {savedMessage && <p className="tx-hero__saved" role="status">✓ {savedMessage}</p>}
            </section>

            <TransactionFlags
              key={expense.id}
              expense={expense}
              suggestedName={(id) => getCategoryDisplay(id, categories).name}
              onOpenLinked={onOpenLinked}
              onAnswer={onAnswerFlag}
              onMove={onMoveCategory}
            />

            <TransferMatch key={`transfer-${expense.id}`} expense={expense} onOpen={onOpenLinked} onFile={onFileTransfer} />

            <dl className="tx-facts">
              {partCount > 0 && <SplitParts expense={expense} onOpen={onOpenLinked} />}
              {partCount < 2 && <div className="tx-facts__row">
                <dt>Category</dt>
                <dd>
                  <span className={`ledger-cat${shownCategoryId ? '' : ' ledger-cat--none'}`}>
                    {shownCategoryId && <span aria-hidden="true">{category.icon} </span>}
                    {categoryPath && shownCategoryId ? categoryPath.replace(' > ', ' › ') : category.name}
                  </span>
                  {expense.category_id && !partCount && onEdit && (
                    <button type="button" className="tx-link-btn tx-facts__action" onClick={() => onEdit({ withRule: true })}>
                      Make a rule
                    </button>
                  )}
                </dd>
              </div>}
              <PaidBack expense={expense} onOpen={onOpenLinked} />
              <div className="tx-facts__row">
                <dt>Account</dt>
                <dd>{accountNameMap[expense.account_id] || `Account ${expense.account_id}`}</dd>
              </div>
              {partCount < 2 && <div className="tx-facts__row">
                <dt>Holiday</dt>
                <dd>
                  {holidayName ? (
                    <span className="ledger-tag ledger-tag--holiday">{assignedHoliday?.flag || '✈️'} {holidayName}</span>
                  ) : viewSuggested ? (
                    <>
                      <span className="tx-facts__muted">None · dated during {viewSuggested.flag || '✈️'} {viewSuggested.name}</span>
                      {onAddHoliday && (
                        <button
                          type="button"
                          className="tx-link-btn tx-facts__action"
                          onClick={() => addSuggestedHoliday(viewSuggested)}
                          disabled={addingHoliday === 'saving'}
                        >
                          {addingHoliday === 'saving' ? 'Adding…' : 'Add it'}
                        </button>
                      )}
                      {addingHoliday === 'failed' && (
                        <span className="tx-field__error" role="alert"> Couldn’t add it. Check the backend is running.</span>
                      )}
                    </>
                  ) : (
                    <span className="tx-facts__muted">None</span>
                  )}
                </dd>
              </div>}
              <div className="tx-facts__row">
                <dt>Notes</dt>
                <dd>{expense.notes ? <span className="tx-facts__notes">{expense.notes}</span> : <span className="tx-facts__muted">None</span>}</dd>
              </div>
            </dl>

            <div className="tx-panel__primary">
              <button type="button" className="button" onClick={() => onEdit()}>Edit</button>
            </div>

            <PurchaseSearchLinks expense={expense} />

            <SimilarTransactions expense={expense} onOpen={onOpenTransaction} onSeeAll={onSeeAll} />

            <NearbyTransactions key={`nearby-${expense.id}`} expense={expense} accountNameMap={accountNameMap} onOpen={onOpenTransaction} />

            <footer className="tx-panel__footer">
              {confirm === 'delete' ? (
                <div className="tx-panel__confirm tx-panel__confirm--inline" role="alertdialog" aria-label="Delete this transaction?">
                  <span>Delete permanently? This can’t be undone.</span>
                  <button type="button" className="inlineButton" onClick={() => setConfirm(null)} disabled={saving}>Cancel</button>
                  <button type="button" className="button tx-button--danger" onClick={confirmDelete} disabled={saving}>
                    {saving ? 'Deleting…' : 'Delete'}
                  </button>
                </div>
              ) : (
                <button type="button" className="tx-link-btn tx-link-btn--danger" onClick={() => setConfirm('delete')}>
                  Delete transaction
                </button>
              )}
              {error && <p className="tx-field__error" role="alert">{error}</p>}
              {expense.transaction_hash && (
                <p className="tx-panel__id" title={expense.transaction_hash}>ID {expense.transaction_hash.slice(0, 12)}</p>
              )}
            </footer>
          </div>
        )}

        {editing && (
          <form className="tx-panel__body tx-form" onSubmit={submit} noValidate>
            <div className="tx-field">
              <label className="tx-field__label" htmlFor={fid('description')}>Description</label>
              <input
                data-autofocus
                type="text"
                value={form.description}
                onChange={e => set('description')(e.target.value)}
                {...errorProps('description')}
              />
              {fieldError('description')}
            </div>

            <div className="tx-form__row">
              <div className="tx-field">
                <label className="tx-field__label" htmlFor={fid('amount')}>Amount (£)</label>
                <input
                  type="number"
                  inputMode="decimal"
                  min="0"
                  step="0.01"
                  value={form.amount}
                  onChange={e => setForm(f => withAmount(f, e.target.value))}
                  {...errorProps('amount')}
                />
                {fieldError('amount')}
              </div>
              <fieldset className="tx-field tx-segmented">
                <legend className="tx-field__label">Type</legend>
                <div className="tx-segmented__options">
                  {[[false, 'Spending'], [true, 'Income']].map(([value, label]) => (
                    <label key={label} className={`tx-segmented__option${form.is_income === value ? ' tx-segmented__option--on' : ''}`}>
                      <input type="radio" name="tx-type" checked={form.is_income === value} onChange={() => setForm(f => withType(f, value))} />
                      {label}
                    </label>
                  ))}
                </div>
              </fieldset>
            </div>

            <div className="tx-form__row">
              <div className="tx-field">
                <label className="tx-field__label" htmlFor={fid('date')}>Date</label>
                <input type="date" value={form.date} onChange={e => set('date')(e.target.value)} {...errorProps('date')} />
                {fieldError('date')}
              </div>
              <div className="tx-field">
                <label className="tx-field__label" htmlFor={fid('account_id')}>Account</label>
                <select value={form.account_id} onChange={e => set('account_id')(e.target.value)} {...errorProps('account_id')}>
                  <option value="">Choose…</option>
                  {Object.entries(accountNameMap).map(([id, name]) => <option key={id} value={id}>{name}</option>)}
                </select>
                {fieldError('account_id')}
              </div>
            </div>

            {form.splits.length === 0 && <div className="tx-field">
              <label className="tx-field__label" htmlFor={fid('category')}>Category</label>
              <CategoryPicker
                id={fid('category')}
                categories={categories}
                value={form.category_id}
                onChange={set('category_id')}
                ariaLabel="Category"
                placeholder="Uncategorised"
                className="tx-picker"
              />
              <RuleBuilder
                rule={rule}
                onChange={setRule}
                description={form.description}
                notes={form.notes}
                categoryId={form.category_id}
                categoryLabel={form.category_id ? `${category.icon} ${category.name}` : ''}
                preview={rulePreviewState}
              />
            </div>}

            <SplitEditor
              form={form}
              onChange={changeSplit}
              categories={categories}
              holidays={holidays}
              expenseId={expense?.id ?? null}
              showErrors={touched}
            />

            {form.splits.length === 0 && <div className="tx-field">
              <label className="tx-field__label" htmlFor={fid('holiday')}>Holiday</label>
              <select id={fid('holiday')} value={form.holiday_id} onChange={e => set('holiday_id')(e.target.value)}>
                <option value="">None</option>
                {holidays.map(h => (
                  <option key={h.id} value={h.id}>{h.flag || '✈️'} {h.name}</option>
                ))}
              </select>
              {suggested && (
                <span className="tx-field__hint">
                  Dated during {suggested.flag || '✈️'} {suggested.name}.{' '}
                  <button type="button" className="tx-link-btn" onClick={() => set('holiday_id')(String(suggested.id))}>Add it</button>
                </span>
              )}
            </div>}

            <div className="tx-field">
              <label className="tx-field__label" htmlFor={fid('notes')}>Notes</label>
              <textarea id={fid('notes')} rows={3} value={form.notes} onChange={e => set('notes')(e.target.value)} placeholder="Optional" />
            </div>

            {/* To read while choosing a category; opening one here would lose the edit. */}
            {mode === 'edit' && expense && <NearbyTransactions expense={expense} accountNameMap={accountNameMap} />}

            {error && <p className="tx-field__error" role="alert">{error}</p>}

            <footer className="tx-form__actions">
              <span className="tx-form__hint">{dirty ? 'Unsaved changes' : ''}</span>
              <button type="button" className="inlineButton" onClick={requestCancelEdit} disabled={saving}>Cancel</button>
              <button type="submit" className="button" disabled={saving || (mode === 'edit' && !dirty) || !!ruleError}>
                {saving ? 'Saving…' : mode === 'create' ? 'Add transaction' : !formChanged && rule.on ? 'Create rule' : 'Save changes'}
              </button>
            </footer>
          </form>
        )}
      </aside>
    </>
  );
}
