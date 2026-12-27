// src/features/categories/components/CategoryManager.jsx
// Settings → Categories: main categories and the subcategories under each.
// Adding, editing and deleting happen in dialogs; a row's "+ Add" opens the add one with
// that parent chosen. A subcategory's chip edits it, and the chip's × deletes it.
import { useState } from 'react';
import SettingsPanel, { SettingsEmpty } from '../../../components/SettingsPanel';
import Toast from '../../../components/ui/Toast';
import CategoryDialog from './CategoryDialog';
import DeleteCategoryDialog from './DeleteCategoryDialog';
import '../../../styles/lists.css';

export default function CategoryManager({
  categories = [], onCreateCategory, onUpdateCategory, onDeleteCategory, loading, error,
}) {
  const [dialog, setDialog] = useState(null); // null | { parentId } to add | { category } to edit
  const [deleting, setDeleting] = useState(null);
  const [toast, setToast] = useState(null);

  const notify = (message) => setToast({ id: Date.now(), message });

  const save = async ({ name, icon, parentId }) => {
    if (dialog.category) {
      const updated = await onUpdateCategory(dialog.category.id, { name, icon, parent_id: parentId });
      notify(`Saved ${updated?.name ?? name}.`);
    } else {
      await onCreateCategory(name, parentId);
      const parent = categories.find(c => c.id === parentId);
      notify(parent ? `Added ${name} under ${parent.name}.` : `Added ${name}.`);
    }
    setDialog(null);
  };

  const confirmDelete = async (moveTo) => {
    await onDeleteCategory(deleting.id, moveTo);
    setDeleting(null);
    notify(`Deleted ${deleting.name}.`);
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
                <th className="settings-table__actions-col"><span className="visually-hidden">Actions</span></th>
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
                        ? cat.subcategories.map(sub => (
                          <span key={sub.id} className="settings-chip settings-chip--editable">
                            <button
                              type="button"
                              className="settings-chip__edit"
                              title="Edit"
                              aria-label={`Edit ${sub.name}`}
                              onClick={() => setDialog({ category: sub })}
                            >
                              {sub.name}
                            </button>
                            <button
                              type="button"
                              className="settings-chip__delete"
                              title="Delete"
                              aria-label={`Delete ${sub.name}`}
                              onClick={() => setDeleting(sub)}
                            >
                              ×
                            </button>
                          </span>
                        ))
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
                  <td>
                    <div className="ledger-row__actions">
                      <button
                        type="button"
                        className="ledger-row__action"
                        title="Edit"
                        aria-label={`Edit ${cat.name}`}
                        onClick={() => setDialog({ category: cat })}
                      >
                        ✏️
                      </button>
                      <button
                        type="button"
                        className="ledger-row__action ledger-row__action--delete"
                        title="Delete"
                        aria-label={`Delete ${cat.name}`}
                        onClick={() => setDeleting(cat)}
                      >
                        🗑️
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
          key={dialog.category?.id ?? `new-${dialog.parentId ?? 'top'}`}
          categories={categories}
          category={dialog.category}
          parentId={dialog.parentId}
          onSave={save}
          onClose={() => setDialog(null)}
        />
      )}

      {deleting && (
        <DeleteCategoryDialog
          key={deleting.id}
          category={deleting}
          categories={categories}
          onDelete={confirmDelete}
          onClose={() => setDeleting(null)}
        />
      )}

      <Toast key={toast?.id} message={toast?.message} onDismiss={() => setToast(null)} />
    </SettingsPanel>
  );
}
