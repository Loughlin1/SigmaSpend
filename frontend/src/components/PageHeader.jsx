// src/components/PageHeader.jsx
import { usePageTitle } from '../app/navigation';

export default function PageHeader({ title, description, actions }) {
  usePageTitle(title);
  return (
    <header className="page-header">
      <div>
        <h1 className="page-header__title">{title}</h1>
        {description && <p className="page-header__description">{description}</p>}
      </div>
      {actions && <div className="page-header__actions">{actions}</div>}
    </header>
  );
}
