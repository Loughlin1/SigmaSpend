// src/components/SettingsPanel.jsx
// A Settings tab's content: a card with a title, a line on what it's for, and the
// tab's main action (such as "+ Add account") at the top right.
import { useId } from 'react';
import '../styles/settings.css';

export default function SettingsPanel({ title, description, actions, children }) {
  const titleId = useId();
  return (
    <section className="settings-panel" aria-labelledby={titleId}>
      <header className="settings-panel__header">
        <div>
          <h2 id={titleId} className="settings-panel__title">{title}</h2>
          {description && <p className="settings-panel__description">{description}</p>}
        </div>
        {actions && <div className="settings-panel__actions">{actions}</div>}
      </header>
      {children}
    </section>
  );
}

// Shown in place of a table that has nothing in it yet.
export function SettingsEmpty({ title, children }) {
  return (
    <div className="settings-empty">
      <p className="settings-empty__title">{title}</p>
      {children}
    </div>
  );
}
