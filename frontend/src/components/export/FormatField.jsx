// PDF or CSV, for the export dialogs.
const FORMATS = [
  { value: 'pdf', label: 'PDF', hint: 'to read or send' },
  { value: 'csv', label: 'CSV', hint: 'for a spreadsheet' },
];

export default function FormatField({ value, onChange }) {
  return (
    <fieldset className="export-formats">
      <legend className="import-dialog__label">Format</legend>
      {FORMATS.map(f => (
        <label key={f.value} className="import-dialog__check">
          <input type="radio" name="export-format" value={f.value} checked={value === f.value} onChange={() => onChange(f.value)} />
          <span><strong>{f.label}</strong> {f.hint}</span>
        </label>
      ))}
      {value === 'pdf' && (
        <span className="import-dialog__hint">Your browser’s print window opens next. Choose “Save as PDF” there.</span>
      )}
    </fieldset>
  );
}
