// A labelled setting with an optional hint underneath (hint id: `${id}-hint`).
export default function SettingField({ id, label, hint, children }) {
  return (
    <div className="pc-field">
      <label htmlFor={id} className="pc-field__label">{label}</label>
      {children}
      {hint && <p id={`${id}-hint`} className="pc-field__hint">{hint}</p>}
    </div>
  );
}
