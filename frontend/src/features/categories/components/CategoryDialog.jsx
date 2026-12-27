// src/features/categories/components/CategoryDialog.jsx
// Adds a category, or edits one when `category` is given: its name, icon and where it sits.
import { useId, useState } from 'react';
import FormDialog, { DialogField } from '../../../components/ui/FormDialog';
import CategoryTransactions from './CategoryTransactions';
import { controlProps } from '../../../components/ui/dialogControl';

export default function CategoryDialog({ categories, category = null, parentId = null, onSave, onClose }) {
  const startParent = category ? category.parent_id : parentId;
  const [name, setName] = useState(category?.name ?? '');
  const [icon, setIcon] = useState(category?.icon ?? '');
  const [parent, setParent] = useState(startParent == null ? '' : String(startParent));
  const [touched, setTouched] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState(null);
  const id = useId();

  const parentName = categories.find(c => String(c.id) === parent)?.name;
  const nameError = touched && !name.trim() ? 'Give the category a name' : null;
  // Categories are two levels deep, so one with subcategories has to stay a main category.
  const hasSubcategories = category?.subcategories?.length > 0;

  const save = async () => {
    setTouched(true);
    if (!name.trim()) return;
    setSaving(true);
    setSaveError(null);
    try {
      await onSave({ name: name.trim(), icon: icon.trim() || null, parentId: parent === '' ? null : Number(parent) });
    } catch (err) {
      const detail = err?.response?.data?.detail;
      setSaveError(typeof detail === 'string'
        ? detail
        : `Couldn’t ${category ? 'save' : 'add'} the category. Check the backend is running, then try again.`);
      setSaving(false);
    }
  };

  let title = 'Add a category';
  if (category) title = `Edit ${category.name}`;
  else if (parentId != null && parentName) title = `Add a subcategory to ${parentName}`;

  let parentHint = `A subcategory of ${parentName}.`;
  if (hasSubcategories) parentHint = 'It has subcategories, so it has to be a main category.';
  else if (parent === '') parentHint = 'A main category, with room for subcategories of its own.';

  const addLabel = parent === '' ? 'Add category' : 'Add subcategory';

  return (
    <FormDialog
      title={title}
      onClose={onClose}
      onSubmit={save}
      submitLabel={category ? 'Save changes' : addLabel}
      saving={saving}
      error={saveError}
    >
      <DialogField id={`${id}-name`} label="Name" error={nameError}>
        <input
          {...controlProps(`${id}-name`, nameError)}
          value={name}
          onChange={e => setName(e.target.value)}
          placeholder={parent === '' ? 'e.g. Utilities' : 'e.g. Electricity'}
          maxLength={80}
        />
      </DialogField>
      {category && (
        <DialogField
          id={`${id}-icon`}
          label="Icon (optional)"
          hint={parent === '' ? 'An emoji shown beside the name.' : `An emoji. Leave it empty to use ${parentName}’s.`}
        >
          <input
            {...controlProps(`${id}-icon`)}
            value={icon}
            onChange={e => setIcon(e.target.value)}
            placeholder="e.g. 💡"
            maxLength={16}
          />
        </DialogField>
      )}
      <DialogField id={`${id}-parent`} label="Sits under" hint={parentHint}>
        <select
          {...controlProps(`${id}-parent`)}
          value={parent}
          onChange={e => setParent(e.target.value)}
          disabled={hasSubcategories}
        >
          <option value="">Nothing: it’s a main category</option>
          {categories.filter(c => c.id !== category?.id).map(c => (
            <option key={c.id} value={c.id}>{c.icon ? `${c.icon} ` : ''}{c.name}</option>
          ))}
        </select>
      </DialogField>
      {category && <CategoryTransactions category={category} />}
    </FormDialog>
  );
}
