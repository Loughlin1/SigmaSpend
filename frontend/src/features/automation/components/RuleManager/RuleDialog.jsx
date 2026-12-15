// Add or edit a rule: a keyword, where to look for it, and the category it files into.
// While typing, it shows how many existing transactions the keyword matches.
import { useId, useState } from 'react';
import FormDialog, { DialogField } from '../../../../components/ui/FormDialog';
import { controlProps } from '../../../../components/ui/dialogControl';
import CategoryPicker from '../../../../components/ui/CategoryPicker/CategoryPicker';
import useRulePreview from '../../../ledger/hooks/useRulePreview';
import { MIN_KEYWORD_LENGTH } from '../../../ledger/utils/ruleKeyword';

const FIELDS = [
  { key: 'description', label: 'Description' },
  { key: 'notes', label: 'Notes' },
];

const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

export default function RuleDialog({ rule, categories, onSave, onClose }) {
  const editing = !!rule;
  const [keyword, setKeyword] = useState(rule?.keyword ?? '');
  const [matchField, setMatchField] = useState(rule?.match_field ?? 'description');
  const [categoryId, setCategoryId] = useState(rule?.category_id ? String(rule.category_id) : '');
  const [applyNow, setApplyNow] = useState(true);
  const [touched, setTouched] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState(null);
  const id = useId();

  const trimmed = keyword.trim().toLowerCase();
  const unchanged = editing && trimmed === rule.keyword && matchField === (rule.match_field ?? 'description');
  const preview = useRulePreview({ on: true, keyword, match_field: matchField }, categoryId);
  const duplicate = !unchanged && preview.data?.duplicate;

  const keywordError = touched && !trimmed ? 'Enter a word or phrase to look for' : duplicate ? 'There’s already a rule for this keyword' : null;
  const categoryError = touched && !categoryId ? 'Choose the category to file matches under' : null;
  const uncategorised = preview.data?.uncategorised_count ?? 0;

  const previewHint = () => {
    if (trimmed.length < MIN_KEYWORD_LENGTH) return 'Matches whole words, ignoring case.';
    if (preview.pending) return 'Checking your transactions…';
    if (preview.error || !preview.data) return null;
    const { match_count: count } = preview.data;
    if (!count) return 'No existing transactions match yet.';
    return `Matches ${plural(count, 'transaction')}${uncategorised ? `, ${uncategorised} not yet categorised` : ''}.`;
  };

  const save = async () => {
    setTouched(true);
    if (!trimmed || !categoryId || duplicate) return;
    setSaving(true);
    setSaveError(null);
    try {
      await onSave({
        keyword: trimmed,
        match_field: matchField,
        category_id: Number(categoryId),
        ...(!editing && { apply_to_uncategorised: applyNow && uncategorised > 0 }),
      });
    } catch (err) {
      setSaveError(err?.response?.data?.detail || 'Couldn’t save the rule. Check the backend is running, then try again.');
      setSaving(false);
    }
  };

  return (
    <FormDialog
      title={editing ? 'Edit rule' : 'Add a rule'}
      onClose={onClose}
      onSubmit={save}
      submitLabel={editing ? 'Save changes' : 'Add rule'}
      saving={saving}
      error={saveError}
    >
      <DialogField id={`${id}-kw`} label="When the transaction contains" error={keywordError} hint={previewHint()}>
        <input
          {...controlProps(`${id}-kw`, keywordError)}
          value={keyword}
          onChange={e => setKeyword(e.target.value)}
          placeholder="e.g. tesco"
          maxLength={200}
        />
      </DialogField>

      <div className="import-dialog__field">
        <span className="import-dialog__label" id={`${id}-field`}>Look in</span>
        <div className="segmented" role="group" aria-labelledby={`${id}-field`}>
          {FIELDS.map(f => (
            <button
              key={f.key}
              type="button"
              className="segmented__option"
              aria-pressed={matchField === f.key}
              onClick={() => setMatchField(f.key)}
            >
              {f.label}
            </button>
          ))}
        </div>
      </div>

      <DialogField id={`${id}-cat`} label="File it under" error={categoryError}>
        <CategoryPicker
          id={`${id}-cat`}
          value={categoryId}
          onChange={setCategoryId}
          categories={categories}
          uncategorizedValue={null}
          parentTag="General"
          placeholder="Choose a category"
          ariaLabel="File it under"
          className="import-dialog__control"
        />
      </DialogField>

      {!editing && uncategorised > 0 && !duplicate && (
        <label className="import-dialog__check">
          <input type="checkbox" checked={applyNow} onChange={e => setApplyNow(e.target.checked)} />
          <span>Also file the {plural(uncategorised, 'uncategorised transaction')} it matches now</span>
        </label>
      )}
      {editing && (
        <span className="import-dialog__hint">
          Changing a rule affects future imports. Transactions it has already filed stay where they are.
        </span>
      )}
    </FormDialog>
  );
}
