// src/features/categories/components/DeleteCategoryDialog.jsx
// Confirms deleting a category: says what uses it, and asks where its transactions and
// rules should go. A subcategory's go to its main category unless you choose otherwise.
import { useEffect, useId, useState } from 'react';
import FormDialog, { DialogField } from '../../../components/ui/FormDialog';
import CategoryPicker from '../../../components/ui/CategoryPicker/CategoryPicker';
import CategoryTransactions from './CategoryTransactions';
import { categoryApi } from '../../../api/client';

const COUNTED_AS = {
  pay: 'pay on the Pay page',
  investing: 'investing on the Investments page',
  saving: 'saving on the Investments page',
  interest: 'interest on the Tax page',
};

const plural = (n, word) => `${n.toLocaleString('en-GB')} ${word}${n === 1 ? '' : 's'}`;

function joinList(items) {
  return items.length < 2 ? items.join('') : `${items.slice(0, -1).join(', ')} and ${items.at(-1)}`;
}

export default function DeleteCategoryDialog({ category, categories, onDelete, onClose }) {
  const [usage, setUsage] = useState(null);
  const [moveTo, setMoveTo] = useState(category.parent_id == null ? '' : String(category.parent_id));
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState(null);
  const id = useId();

  useEffect(() => {
    let current = true;
    categoryApi.usage(category.id)
      .then(data => { if (current) setUsage(data); })
      .catch(() => { if (current) setError('Couldn’t check what uses this category. Check the backend is running, then try again.'); });
    return () => { current = false; };
  }, [category.id]);

  const subcategories = category.subcategories ?? [];
  const targets = categories
    .filter(c => c.id !== category.id)
    .map(c => ({ ...c, subcategories: (c.subcategories ?? []).filter(s => s.id !== category.id) }));

  const inUse = usage && (usage.transactions > 0 || usage.rules > 0);
  const used = usage && [
    usage.transactions > 0 && plural(usage.transactions, 'transaction'),
    usage.rules > 0 && plural(usage.rules, 'rule'),
  ].filter(Boolean);

  let hint = 'They move to the category you chose.';
  if (usage && moveTo === '') {
    hint = [
      usage.transactions > 0 && 'The transactions become uncategorised.',
      usage.rules > 0 && 'The rules are deleted.',
    ].filter(Boolean).join(' ');
  }

  const submit = async () => {
    if (!usage) return; // never delete before saying what it affects
    setDeleting(true);
    setError(null);
    try {
      await onDelete(inUse && moveTo !== '' ? Number(moveTo) : null);
    } catch (err) {
      const detail = err?.response?.data?.detail;
      setError(typeof detail === 'string' ? detail : 'Couldn’t delete the category. Check the backend is running, then try again.');
      setDeleting(false);
    }
  };

  return (
    <FormDialog
      title={`Delete ${category.name}?`}
      onClose={onClose}
      onSubmit={submit}
      submitLabel={category.parent_id == null ? 'Delete category' : 'Delete subcategory'}
      savingLabel="Deleting…"
      saving={deleting}
      error={error}
      danger
    >
      {/* Takes the focus on opening, so the category picker doesn't open by itself. */}
      <p className="import-dialog__text" tabIndex={-1} data-autofocus>
        {subcategories.length > 0 && (
          <>Its {subcategories.length === 1 ? 'subcategory' : 'subcategories'} {joinList(subcategories.map(s => s.name))} will be deleted too. </>
        )}
        {!usage && !error && 'Checking what uses it…'}
        {usage && (inUse ? `Used by ${joinList(used)}. ` : 'No transactions or rules use it. ')}
        {usage?.budgets > 0 && `${usage.budgets === 1 ? 'Its budget' : `${usage.budgets} budgets`} will be removed. `}
        {usage?.counted_as.length > 0 && `It will stop counting as ${joinList(usage.counted_as.map(k => COUNTED_AS[k] ?? k))}. `}
        {usage && 'This can’t be undone.'}
      </p>

      {inUse && (
        <DialogField id={`${id}-move`} label={`Move ${usage.transactions > 0 ? 'transactions' : 'rules'}${usage.transactions > 0 && usage.rules > 0 ? ' and rules' : ''} to`} hint={hint}>
          <CategoryPicker
            id={`${id}-move`}
            value={moveTo}
            onChange={setMoveTo}
            categories={targets}
            parentTag="General"
            ariaLabel="Move to"
          />
        </DialogField>
      )}

      {usage?.transactions > 0 && <CategoryTransactions category={category} />}
    </FormDialog>
  );
}
