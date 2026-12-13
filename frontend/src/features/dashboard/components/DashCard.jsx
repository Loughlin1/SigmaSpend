// src/features/dashboard/components/DashCard.jsx
import { useId } from 'react';
import { Link } from 'react-router';

// A dashboard card: a titled region with an optional "see more" link in its header.
export default function DashCard({ title, subtitle, linkTo, linkLabel, className = '', children }) {
  const titleId = useId();
  return (
    <section className={`dash-card ${className}`} aria-labelledby={titleId}>
      <header className="dash-card__header">
        <div>
          <h2 id={titleId} className="dash-card__title">{title}</h2>
          {subtitle && <p className="dash-card__subtitle">{subtitle}</p>}
        </div>
        {linkTo && <Link className="dash-card__link" to={linkTo}>{linkLabel} →</Link>}
      </header>
      {children}
    </section>
  );
}
