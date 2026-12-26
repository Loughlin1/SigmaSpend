// Which categories count as investing and as saving. Shows the chosen ones with Change;
// with nothing chosen yet, categories are suggested (names like Investments, Pension or
// ISA count as investing; the rest of the Savings bucket as saving) and the pickers are
// shown open so you can confirm or change them.
import { useId, useState } from 'react';
import CategoryPicker from '../../../components/ui/CategoryPicker/CategoryPicker';

const toIds = (v) => (v ? v.split(',').map(Number).filter(Boolean) : []);
const names = (cats) => (cats.length ? cats.map(c => c.name).join(', ') : 'none');

export default function CategoryChooser({ categories, summary, onSave }) {
  const { investment_categories: investing = [], savings_categories: saving = [], categories_suggested: suggested } = summary;
  const [editing, setEditing] = useState(false);
  const open = editing || suggested;
  const ids = { inv: useId(), sav: useId(), panel: useId() };

  const save = (changes) => onSave({
    investment_category_ids: investing.map(c => c.id),
    savings_category_ids: saving.map(c => c.id),
    ...changes,
  });

  if (!open) {
    return (
      <p className="pay-received__chosen inv-chosen">
        <span className="pay-received__chosen-label">Investing:</span> <span>{names(investing)}</span>
        <span className="pay-received__chosen-label">Saving:</span> <span>{names(saving)}</span>
        <button type="button" className="link-button" aria-expanded={false} aria-controls={ids.panel}
          onClick={() => setEditing(true)}>Change categories</button>
      </p>
    );
  }
  return (
    <div id={ids.panel} className="inv-pickers">
      {suggested && (
        <p className="pc-field__hint">Suggested from your categories. Check them, then they’ll be saved as you change them.</p>
      )}
      <div className="pay-received__picker">
        <label htmlFor={ids.inv} className="pc-field__label">Categories that count as investing</label>
        <CategoryPicker id={ids.inv} categories={categories} multiple uncategorizedValue={null}
          value={investing.map(c => c.id).join(',')} placeholder="Choose categories…" ariaLabel="Categories that count as investing"
          onChange={v => save({ investment_category_ids: toIds(v) })} />
      </div>
      <div className="pay-received__picker">
        <label htmlFor={ids.sav} className="pc-field__label">Categories that count as saving</label>
        <CategoryPicker id={ids.sav} categories={categories} multiple uncategorizedValue={null}
          value={saving.map(c => c.id).join(',')} placeholder="Choose categories…" ariaLabel="Categories that count as saving"
          onChange={v => save({ savings_category_ids: toIds(v) })} />
      </div>
      <div>
        {suggested
          ? <button type="button" className="inlineButton" onClick={() => { save({}); setEditing(false); }}>Use these</button>
          : <button type="button" className="link-button" onClick={() => setEditing(false)}>Done</button>}
      </div>
    </div>
  );
}
