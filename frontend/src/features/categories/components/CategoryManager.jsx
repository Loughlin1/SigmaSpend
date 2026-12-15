// src/features/categories/components/CategoryManager.jsx
// Settings → Categories: main categories and the subcategories under each.
// Adding happens in a dialog; a row's "Add subcategory" opens it with that parent chosen.
import { useId, useState } from 'react';
import SettingsPanel, { SettingsEmpty } from '../../../components/SettingsPanel';
import FormDialog, { DialogField } from '../../../components/ui/FormDialog';
import { controlProps } from '../../../components/ui/dialogControl';
import Toast from '../../../components/ui/Toast';
import '../../../styles/lists.css';

function CategoryDialog({ categories, parentId, onSave, onClose }) {
  const [name, setName] = useState('');
  const [parent, setParent] = useState(parentId == null ? '' : String(parentId));
  const [touched, setTouched] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState(null);
  const id = useId();

  const parentName = categories.find(c => String(c.id) === parent)?.name;
  const nameError = touched && !name.trim() ? 'Give the category a name' : null;

  const save = async () => {
    setTouched(true);
    if (!name.trim()) return;
    setSaving(true);
    setSaveError(null);
    try {
      await onSave(name.trim(), parent === '' ? null : Number(parent));
    } catch (err) {
      setSaveError(err?.response?.data?.detail || 'Couldn’t add the category. Check the backend is running, then try again.');
      setSaving(false);
    }
  };

  return (
    <FormDialog
      title={parentId != null && parentName ? `Add a subcategory to ${parentName}` : 'Add a category'}
      onClose={onClose}
      onSubmit={save}
      submitLabel={parent === '' ? 'Add category' : 'Add subcategory'}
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
      <DialogField
        id={`${id}-parent`}
        label="Sits under"
        hint={parent === '' ? 'A main category, with room for subcategories of its own.' : `A subcategory of ${parentName}.`}
      >
        <select {...controlProps(`${id}-parent`)} value={parent} onChange={e => setParent(e.target.value)}>
          <option value="">Nothing: it’s a main category</option>
          {categories.map(c => <option key={c.id} value={c.id}>{c.icon ? `${c.icon} ` : ''}{c.name}</option>)}
        </select>
      </DialogField>
    </FormDialog>
  );
}

export default function CategoryManager({ categories = [], onCreateCategory, loading, error }) {
  const [dialog, setDialog] = useState(null); // null | { parentId }
  const [toast, setToast] = useState(null);

  const save = async (name, parentId) => {
    await onCreateCategory(name, parentId);
    setDialog(null);
    const parent = categories.find(c => c.id === parentId);
    setToast({ id: Date.now(), message: parent ? `Added ${name} under ${parent.name}.` : `Added ${name}.` });
  };

  const addButton = (
    <button type="button" className="button" onClick={() => setDialog({ parentId: null })}>+ Add category</button>
  );

  return (
    <SettingsPanel
      title="Categories"
      description="How your spending is grouped. Each main category can have subcategories for more detail."
      actions={categories.length > 0 && addButton}
    >
      {error && <p className="errorText" role="alert">Couldn’t load your categories. Check the backend is running, then reload.</p>}

      {loading && categories.length === 0 ? (
        <p className="settings-panel__note">Loading categories…</p>
      ) : categories.length === 0 ? (
        <SettingsEmpty title="No categories yet">
          <p>Add categories to sort your transactions and set budgets.</p>
          {addButton}
        </SettingsEmpty>
      ) : (
        <div className="settings-table-wrap">
          <table className="settings-table">
            <thead>
              <tr>
                <th style={{ width: '28%' }}>Category</th>
                <th>Subcategories</th>
              </tr>
            </thead>
            <tbody>
              {categories.map(cat => (
                <tr key={cat.id}>
                  <td>
                    <span className="settings-table__primary">
                      <span aria-hidden="true">{cat.icon || '📁'}</span> {cat.name}
                    </span>
                  </td>
                  <td>
                    <div className="settings-subcats">
                      {cat.subcategories?.length > 0
                        ? cat.subcategories.map(sub => <span key={sub.id} className="settings-chip">{sub.name}</span>)
                        : <span className="settings-table__muted">None</span>}
                      <button
                        type="button"
                        className="link-button"
                        onClick={() => setDialog({ parentId: cat.id })}
                        aria-label={`Add a subcategory to ${cat.name}`}
                      >
                        + Add
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {dialog && (
        <CategoryDialog
          key={dialog.parentId ?? 'top'}
          categories={categories}
          parentId={dialog.parentId}
          onSave={save}
          onClose={() => setDialog(null)}
        />
      )}

      <Toast key={toast?.id} message={toast?.message} onDismiss={() => setToast(null)} />
    </SettingsPanel>
  );
}
