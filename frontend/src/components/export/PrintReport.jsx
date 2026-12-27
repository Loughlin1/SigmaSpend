// A report laid out for paper. Mounting it opens the browser's print window, where it can be
// saved as a PDF; it is never shown on screen, and only it is printed. onDone runs when the
// window closes, whether or not anything was saved (the browser doesn't say which).
import { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import '../../styles/printReport.css';

export default function PrintReport({ fileName, title, subtitle, children, onDone }) {
  const done = useRef(onDone);
  useEffect(() => { done.current = onDone; }, [onDone]);

  useEffect(() => {
    const pageTitle = document.title;
    const finish = () => done.current?.();
    document.body.classList.add('is-printing-report');
    document.title = fileName; // the browser suggests this as the PDF's name
    window.addEventListener('afterprint', finish);
    // Waits a tick, so a mount that is undone straight away (React's StrictMode) doesn't print.
    const timer = setTimeout(() => window.print(), 0);
    return () => {
      clearTimeout(timer);
      window.removeEventListener('afterprint', finish);
      document.body.classList.remove('is-printing-report');
      document.title = pageTitle;
    };
  }, [fileName]);

  return createPortal(
    <article className="print-report">
      <header className="print-report__header">
        <h1>{title}</h1>
        {subtitle && <p>{subtitle}</p>}
      </header>
      {children}
      <footer className="print-report__footer">
        Prepared with SigmaSpend on{' '}
        {new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })}
      </footer>
    </article>,
    document.body,
  );
}

/** Headline figures: [[label, value], …]. */
export function ReportFigures({ items }) {
  return (
    <dl className="print-report__figures">
      {items.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}
    </dl>
  );
}

const SHORT = 12; // rows: a table up to this long moves to the next page rather than splitting

/**
 * A titled table. columns: [{ label, num }]; rows: [{ key, cells, kind }], where kind is
 * 'sub' for an indented row or 'total' for a bold one. `compact` fits a table with many columns.
 */
export function ReportTable({ title, columns, rows, compact = false, children }) {
  const className = ['print-report__section', compact && 'print-report__section--compact', rows.length <= SHORT && 'print-report__section--short'];
  return (
    <section className={className.filter(Boolean).join(' ')}>
      <h2>{title}</h2>
      <table>
        <thead>
          <tr>{columns.map(c => <th key={c.label} scope="col" className={c.num ? 'num' : undefined}>{c.label}</th>)}</tr>
        </thead>
        <tbody>
          {rows.map(row => (
            <tr key={row.key} className={row.kind ? `is-${row.kind}` : undefined}>
              {row.cells.map((cell, i) => <td key={columns[i].label} className={columns[i].num ? 'num' : undefined}>{cell}</td>)}
            </tr>
          ))}
        </tbody>
      </table>
      {children}
    </section>
  );
}
