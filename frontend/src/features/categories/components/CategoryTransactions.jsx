// src/features/categories/components/CategoryTransactions.jsx
// Every transaction filed in a category or its subcategories, in a box that scrolls.
// Shown when editing or deleting the category, so you can see what the change affects.
import { useEffect, useId, useState } from 'react';
import { categoryApi } from '../../../api/client';

const money = (n) => `£${n.toLocaleString('en-GB', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const day = (iso) => new Date(`${iso}T00:00:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });

export default function CategoryTransactions({ category }) {
  const [rows, setRows] = useState(null);
  const [failed, setFailed] = useState(false);
  const labelId = useId();

  useEffect(() => {
    let current = true;
    categoryApi.transactions(category.id)
      .then(data => { if (current) setRows(data); })
      .catch(() => { if (current) setFailed(true); });
    return () => { current = false; };
  }, [category.id]);

  if (failed) return <p className="import-dialog__hint--error" role="alert">Couldn’t load this category’s transactions.</p>;
  if (!rows) return <p className="import-dialog__hint">Loading transactions…</p>;
  if (rows.length === 0) return <p className="import-dialog__hint">No transactions are filed here.</p>;

  const hasSubcategories = category.subcategories?.length > 0;
  return (
    <div className="import-dialog__field">
      <span id={labelId} className="import-dialog__label">
        {rows.length === 1 ? '1 transaction' : `${rows.length.toLocaleString('en-GB')} transactions`} filed here
      </span>
      <ul className="category-transactions" aria-labelledby={labelId} tabIndex={0}>
        {rows.map(t => (
          <li key={t.id} className="category-transactions__row">
            <span className="category-transactions__main">
              <span className="category-transactions__description" title={t.description}>{t.description}</span>
              <span className="category-transactions__meta">
                {day(t.date)}{hasSubcategories && ` · ${t.category_name}`}{t.is_part && ' · part of a split'}
              </span>
            </span>
            <span className={`category-transactions__amount${t.is_income ? ' category-transactions__amount--income' : ''}`}>
              {t.is_income ? '+' : ''}{money(t.amount)}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
