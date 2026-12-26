// Add or edit a trip.
import { useEffect, useId, useRef, useState } from 'react';
import FlagPicker from './FlagPicker';
import { flagName, suggestFlag } from '../holidayUtils';
import { isBackdropPress } from '../../../components/ui/backdrop';
import '../../../styles/importDialog.css';

const EMPTY = { name: '', destination: '', start_date: '', end_date: '', notes: '', flag: '' };

const fromHoliday = (h) => (h ? {
  name: h.name ?? '',
  destination: h.destination ?? '',
  start_date: h.start_date ?? '',
  end_date: h.end_date ?? '',
  notes: h.notes ?? '',
  flag: h.flag ?? '',
} : EMPTY);

export default function TripDialog({ holiday, onSave, onClose }) {
  const [form, setForm] = useState(() => fromHoliday(holiday));
  const [touched, setTouched] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState(null);
  const firstRef = useRef(null);
  const ids = { title: useId(), name: useId(), dest: useId(), flag: useId(), start: useId(), end: useId(), notes: useId(), err: useId() };
  const editing = !!holiday;

  const set = (field, value) => setForm(f => ({ ...f, [field]: value }));

  useEffect(() => {
    const previous = document.activeElement;
    firstRef.current?.focus();
    return () => previous?.focus?.();
  }, []);

  useEffect(() => {
    const onKey = (e) => { if (e.key === 'Escape' && !saving) { e.preventDefault(); onClose(); } };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose, saving]);

  const nameError = !form.name.trim() ? 'Give the trip a name' : null;
  const dateError = form.start_date && form.end_date && form.end_date < form.start_date
    ? 'The end date is before the start date'
    : null;
  const suggestion = !form.flag ? suggestFlag(form.destination) : '';

  const submit = async (e) => {
    e.preventDefault();
    setTouched(true);
    if (nameError || dateError) return;
    setSaving(true);
    setSaveError(null);
    try {
      await onSave({
        name: form.name.trim(),
        destination: form.destination.trim() || null,
        start_date: form.start_date || null,
        end_date: form.end_date || null,
        notes: form.notes.trim() || null,
        flag: form.flag || null,
      });
    } catch (err) {
      setSaveError(err?.response?.data?.detail || 'Couldn’t save the trip. Check the backend is running, then try again.');
      setSaving(false);
    }
  };

  return (
    <div className="import-dialog__backdrop" onMouseDown={(e) => { if (isBackdropPress(e) && !saving) onClose(); }}>
      <div className="import-dialog trip-dialog" role="dialog" aria-modal="true" aria-labelledby={ids.title}>
        <div className="import-dialog__header">
          <h2 id={ids.title} className="import-dialog__title">{editing ? 'Edit trip' : 'Add a trip'}</h2>
          <button type="button" className="import-dialog__close" aria-label="Close" onClick={onClose} disabled={saving}>×</button>
        </div>

        <form className="import-dialog__form" onSubmit={submit} noValidate>
          <div className="import-dialog__field">
            <label htmlFor={ids.name} className="import-dialog__label">Trip name</label>
            <input
              id={ids.name}
              ref={firstRef}
              className={`import-dialog__control${touched && nameError ? ' import-dialog__control--invalid' : ''}`}
              value={form.name}
              onChange={e => set('name', e.target.value)}
              placeholder="e.g. Lisbon long weekend"
              aria-invalid={touched && !!nameError}
              aria-describedby={touched && nameError ? `${ids.name}-err` : undefined}
              maxLength={120}
            />
            {touched && nameError && <span id={`${ids.name}-err`} className="import-dialog__hint--error">{nameError}</span>}
          </div>

          <div className="trip-dialog__row">
            <div className="import-dialog__field">
              <label htmlFor={ids.dest} className="import-dialog__label">Destination</label>
              <input
                id={ids.dest}
                className="import-dialog__control"
                value={form.destination}
                onChange={e => set('destination', e.target.value)}
                placeholder="e.g. Lisbon, Portugal"
                maxLength={120}
              />
              {suggestion && (
                <span className="import-dialog__hint">
                  <button type="button" className="link-button" onClick={() => set('flag', suggestion)}>
                    Use the {flagName(suggestion)} flag {suggestion}
                  </button>
                </span>
              )}
            </div>
            <div className="import-dialog__field">
              <span id={ids.flag} className="import-dialog__label">Flag</span>
              <FlagPicker value={form.flag} onChange={v => set('flag', v)} labelledBy={ids.flag} />
            </div>
          </div>

          <div className="trip-dialog__row">
            <div className="import-dialog__field">
              <label htmlFor={ids.start} className="import-dialog__label">First day</label>
              <input
                id={ids.start}
                type="date"
                className="import-dialog__control"
                value={form.start_date}
                onChange={e => set('start_date', e.target.value)}
              />
            </div>
            <div className="import-dialog__field">
              <label htmlFor={ids.end} className="import-dialog__label">Last day</label>
              <input
                id={ids.end}
                type="date"
                className={`import-dialog__control${dateError ? ' import-dialog__control--invalid' : ''}`}
                value={form.end_date}
                min={form.start_date || undefined}
                onChange={e => set('end_date', e.target.value)}
                aria-invalid={!!dateError}
                aria-describedby={dateError ? ids.err : undefined}
              />
            </div>
          </div>
          {dateError && <span id={ids.err} className="import-dialog__hint--error trip-dialog__date-error">{dateError}</span>}
          <span className="import-dialog__hint trip-dialog__date-hint">
            Dates let the Transactions page suggest this trip for anything you spent while away.
          </span>

          <div className="import-dialog__field">
            <label htmlFor={ids.notes} className="import-dialog__label">Notes</label>
            <textarea
              id={ids.notes}
              className="import-dialog__control"
              rows={2}
              value={form.notes}
              onChange={e => set('notes', e.target.value)}
              maxLength={500}
            />
          </div>

          {saveError && <div className="form__error" role="alert">{saveError}</div>}

          <div className="import-dialog__actions">
            <button type="button" className="inlineButton" onClick={onClose} disabled={saving}>Cancel</button>
            <button type="submit" className="button" disabled={saving}>
              {saving ? 'Saving…' : editing ? 'Save changes' : 'Add trip'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
