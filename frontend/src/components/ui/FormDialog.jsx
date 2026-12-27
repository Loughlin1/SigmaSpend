// src/components/ui/FormDialog.jsx
//
// The app's add/edit dialog: a titled form over a dimmed page, with Cancel and a primary
// button. Same look as Import and the trip dialog. Escape or a click outside closes it,
// except while saving. Focus moves into the dialog on open and back where it was on close.
import { useEffect, useId, useRef } from 'react';
import { isBackdropPress } from './backdrop';
import '../../styles/importDialog.css';

export default function FormDialog({
  title,
  onClose,
  onSubmit,
  submitLabel = 'Save',
  savingLabel = 'Saving…',
  saving = false,
  danger = false, // a red primary button, for deleting
  error = null,
  className = '',
  children,
}) {
  const titleId = useId();
  const dialogRef = useRef(null);

  useEffect(() => {
    const previous = document.activeElement;
    const first = dialogRef.current?.querySelector('[data-autofocus], input, select, textarea');
    first?.focus();
    return () => previous?.focus?.();
  }, []);

  useEffect(() => {
    // A picker inside the dialog marks Escape as handled when it only closes its own menu.
    const onKey = (e) => {
      if (e.key === 'Escape' && !e.defaultPrevented && !saving) { e.preventDefault(); onClose(); }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose, saving]);

  const submit = (e) => {
    e.preventDefault();
    if (!saving) onSubmit();
  };

  return (
    <div className="import-dialog__backdrop" onMouseDown={(e) => { if (isBackdropPress(e) && !saving) onClose(); }}>
      <div ref={dialogRef} className={`import-dialog ${className}`} role="dialog" aria-modal="true" aria-labelledby={titleId}>
        <div className="import-dialog__header">
          <h2 id={titleId} className="import-dialog__title">{title}</h2>
          <button type="button" className="import-dialog__close" aria-label="Close" onClick={onClose} disabled={saving}>×</button>
        </div>

        <form className="import-dialog__form" onSubmit={submit} noValidate>
          {children}

          {error && <div className="import-dialog__error" role="alert">{error}</div>}

          <div className="import-dialog__actions">
            <button type="button" className="inlineButton" onClick={onClose} disabled={saving}>Cancel</button>
            <button type="submit" className={`button${danger ? ' import-dialog__submit--danger' : ''}`} disabled={saving}>{saving ? savingLabel : submitLabel}</button>
          </div>
        </form>
      </div>
    </div>
  );
}

// One labelled field. Pass `error` to mark it invalid and show why under it.
export function DialogField({ id, label, hint, error, children }) {
  return (
    <div className="import-dialog__field">
      {label && <label htmlFor={id} className="import-dialog__label">{label}</label>}
      {children}
      {error
        ? <span id={`${id}-err`} className="import-dialog__hint--error">{error}</span>
        : hint && <span className="import-dialog__hint">{hint}</span>}
    </div>
  );
}
