// Add or edit a payslip. Adding starts with the PDF: the app reads it, then shows every
// figure to check. Whatever it couldn't read is empty and flagged. Nothing is saved until
// you confirm. The PDF is shown beside the figures straight from the chosen file, and never kept.
import { useEffect, useId, useState } from 'react';
import FormDialog, { DialogField } from '../../../components/ui/FormDialog';
import { investmentsApi, payslipApi } from '../../../api/client';
import {
  MONEY_FIELDS, errorText, fittingChoices, formFromPayslip, formFromReading, newDeduction, parseMoney, payslipPayload,
  pounds, readingNotes, readingOptions, sumCheck, unexplained, validatePayslip,
} from '../payslipUtils';

function UploadStep({ onRead, onClose }) {
  const id = useId();
  const [file, setFile] = useState(null);
  const [locked, setLocked] = useState(false);
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  const submit = async () => {
    if (!file) { setError('Choose your payslip PDF.'); return; }
    if (locked && !password) { setError('Enter the password for this PDF.'); return; }
    setBusy(true);
    setError(null);
    try {
      const reading = await payslipApi.read(file, password);
      if (!reading.needs_password) { onRead(reading, file, locked); return; }
      if (locked) setError('That password didn’t open the PDF. Try again.');
      setLocked(true);
    } catch (err) {
      setError(errorText(err, 'Couldn’t read this payslip. Try again.'));
    }
    setBusy(false);
  };

  return (
    <FormDialog title="Add a payslip" onClose={onClose} onSubmit={submit} submitLabel="Read payslip"
      savingLabel="Reading…" saving={busy} error={error}>
      <p className="pay-dialog__intro">
        The PDF is read on this computer and isn’t kept. You’ll check every figure before anything is saved.
      </p>
      <DialogField id={`${id}-file`} label="Payslip (PDF)">
        <input id={`${id}-file`} className="import-dialog__control" type="file" accept=".pdf,application/pdf" disabled={busy}
          onChange={e => { setFile(e.target.files?.[0] ?? null); setLocked(false); setPassword(''); setError(null); }} />
      </DialogField>
      {locked && (
        <DialogField id={`${id}-password`} label="PDF password" hint="This PDF is locked. The password is used once and isn’t saved.">
          <input id={`${id}-password`} className="import-dialog__control" type="password" autoComplete="off" autoFocus
            value={password} onChange={e => setPassword(e.target.value)} disabled={busy} />
        </DialogField>
      )}
    </FormDialog>
  );
}

const choiceText = (text) => {
  if (/^\d{4}-\d{2}-\d{2}$/.test(text)) {
    return new Date(`${text}T00:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
  }
  const amount = parseMoney(text);
  return Number.isFinite(amount) ? pounds(amount) : text;
};

/** The amounts found for an unclear figure, to fill it in with a click. */
function Choices({ name, options, value, fits, onChoose }) {
  return (
    <div className="payslip-choices" role="group" aria-label={`Amounts found for ${name}`}>
      {options.map(o => (
        <button key={o.text} type="button" className="payslip-choice" aria-pressed={o.text === value} onClick={() => onChoose(o.text)}>
          <strong>{choiceText(o.text)}</strong>
          {(o.label || o.toDate) && <span>{[o.label, o.toDate && 'year to date'].filter(Boolean).join(', ')}</span>}
          {o.text === fits && <span className="payslip-choice__fits">✓ Makes the payslip add up</span>}
        </button>
      ))}
    </div>
  );
}

function ReviewStep({ payslip, reading, pdfUrl, pdfLocked, onSave, onClose }) {
  const id = useId();
  const [form, setForm] = useState(() => (payslip ? formFromPayslip(payslip) : formFromReading(reading)));
  const [notes] = useState(() => readingNotes(reading));
  const [options] = useState(() => readingOptions(reading));
  const [accounts, setAccounts] = useState([]);
  const [errors, setErrors] = useState({});
  const [error, setError] = useState(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let current = true;
    investmentsApi.accounts()
      .then(rows => { if (current) setAccounts(rows); })
      .catch(() => { if (current) setError('Couldn’t load your pension accounts. You can still save the payslip.'); });
    return () => { current = false; };
  }, []);

  const change = (key, value) => {
    setForm(f => ({ ...f, [key]: value }));
    setErrors(e => ({ ...e, [key]: undefined }));
  };
  const changeDeduction = (key, changes) => {
    setForm(f => ({ ...f, deductions: f.deductions.map(d => (d.key === key ? { ...d, ...changes } : d)) }));
    setErrors(e => ({ ...e, [key]: undefined }));
  };

  const fits = fittingChoices(form, options);

  // A field left empty by the reader stays flagged until it's filled in.
  const field = (key, label, props = {}) => {
    const note = String(form[key]).trim() === '' ? notes[key] : undefined;
    const problem = errors[key] ?? note;
    const input = (
      <DialogField key={key} id={`${id}-${key}`} label={label} error={problem}>
        <input
          id={`${id}-${key}`}
          className={`import-dialog__control${problem ? ' import-dialog__control--invalid' : ''}`}
          type="text" autoComplete="off" value={form[key]} onChange={e => change(key, e.target.value)}
          aria-invalid={Boolean(errors[key])} aria-describedby={problem ? `${id}-${key}-err` : undefined}
          {...props}
        />
      </DialogField>
    );
    if (!options[key]) return input;
    return (
      <div key={key}>
        {input}
        <Choices name={label.replace(' (£)', '')} options={options[key]} value={form[key]} fits={fits[key]} onChoose={v => change(key, v)} />
      </div>
    );
  };
  const money = (key) => {
    const f = MONEY_FIELDS.find(x => x.key === key);
    return field(key, `${f.label} (£)`, { inputMode: 'decimal' });
  };

  const off = unexplained(form);
  const check = off === null ? null : sumCheck(off);
  const hasPension = parseMoney(form.pension_employee) > 0 || parseMoney(form.pension_employer) > 0;
  const choices = accounts.filter(a => (a.kind === 'investments' && !a.is_closed) || String(a.id) === form.pension_account_id);

  const submit = async () => {
    const found = validatePayslip(form);
    setErrors(found);
    if (Object.keys(found).length) { setError('Check the highlighted fields.'); return; }
    setSaving(true);
    setError(null);
    try {
      await onSave({ ...payslipPayload(form), ...(payslip ? {} : { file_hash: reading.file_hash }) });
      onClose();
    } catch (err) {
      setError(errorText(err, 'Couldn’t save this payslip. Try again.'));
      setSaving(false);
    }
  };

  return (
    <FormDialog title={payslip ? 'Edit payslip' : 'Check your payslip'} onClose={onClose} onSubmit={submit}
      submitLabel={payslip ? 'Save' : 'Save payslip'} saving={saving} error={error} className={`payslip-dialog${pdfUrl ? ' payslip-dialog--with-pdf' : ''}`}>
      <div className="payslip-dialog__fields">
        {!payslip && (
          <p className="pay-dialog__intro">
            {reading.has_text
              ? 'Compare these figures with your payslip and correct any that are wrong. Highlighted ones couldn’t be read.'
              : 'This PDF has no text to read (it may be a scan), so enter the figures from your payslip.'}
          </p>
        )}
        {field('employer', 'Employer')}
        <div className="import-dialog__row">
          {field('pay_date', 'Pay date', { type: 'date' })}
          {field('period', 'Pay period (optional)')}
        </div>
        <div className="import-dialog__row">
          {field('tax_code', 'Tax code', { maxLength: 20, placeholder: 'e.g. 1257L' })}
          {field('ni_code', 'NI code', { maxLength: 5, placeholder: 'e.g. A' })}
        </div>
        <div className="import-dialog__row">
          {money('gross_pay')}
          {money('taxable_pay')}
          {money('income_tax')}
          {money('national_insurance')}
          {money('pension_employee')}
          {money('pension_employer')}
        </div>
        {hasPension && (
          <>
            <label className="import-dialog__check">
              <input type="checkbox" checked={form.pension_before_gross} onChange={e => change('pension_before_gross', e.target.checked)} />
              <span>My pension was already taken off the gross pay shown (salary sacrifice)</span>
            </label>
            <DialogField id={`${id}-account`} label="Pension account"
              hint={choices.length
                ? 'Counts these contributions as money put in to this account on the Investments page.'
                : 'Add your pension on the Investments page to count these contributions there.'}>
              <select id={`${id}-account`} className="import-dialog__control" value={form.pension_account_id}
                onChange={e => change('pension_account_id', e.target.value)}>
                <option value="">Don’t count in Investments</option>
                {choices.map(a => <option key={a.id} value={a.id}>{a.name}</option>)}
              </select>
            </DialogField>
          </>
        )}

        <fieldset className="payslip-dialog__others">
          <legend className="import-dialog__label">Other deductions</legend>
          {form.deductions.map((d, i) => {
            const problem = errors[d.key] ?? (d.amount.trim() === '' && d.name
              ? (d.options.length ? 'Unclear which is right. Choose one below, or type it in.' : 'Enter the amount from the payslip.')
              : undefined);
            return (
              <div key={d.key}>
                <div className="payslip-dialog__other">
                  <input className="import-dialog__control" type="text" aria-label={`Deduction ${i + 1} name`} placeholder="e.g. Student loan"
                    autoComplete="off" maxLength={80} value={d.name} onChange={e => changeDeduction(d.key, { name: e.target.value })} />
                  <input className={`import-dialog__control${problem ? ' import-dialog__control--invalid' : ''}`} type="text" inputMode="decimal"
                    aria-label={`Deduction ${i + 1} amount (£)`} aria-describedby={problem ? `${id}-${d.key}-err` : undefined}
                    autoComplete="off" value={d.amount} onChange={e => changeDeduction(d.key, { amount: e.target.value })} />
                  <button type="button" className="inlineButton pay-table__remove" aria-label={`Remove deduction ${i + 1}`}
                    onClick={() => setForm(f => ({ ...f, deductions: f.deductions.filter(x => x.key !== d.key) }))}>Remove</button>
                </div>
                {problem && <span id={`${id}-${d.key}-err`} className="import-dialog__hint--error">{problem}</span>}
                {d.options.length > 0 && (
                  <Choices name={d.name || `deduction ${i + 1}`} options={d.options} value={d.amount} fits={fits[d.key]}
                    onChoose={v => changeDeduction(d.key, { amount: v })} />
                )}
              </div>
            );
          })}
          <button type="button" className="link-button"
            onClick={() => setForm(f => ({ ...f, deductions: [...f.deductions, newDeduction()] }))}>+ Add a deduction</button>
        </fieldset>

        {money('net_pay')}
        <p className={`payslip-dialog__check${check ? ` payslip-check--${check.ok ? 'ok' : 'warn'}` : ''}`} role="status">
          {check
            ? `${check.ok ? '✓' : '!'} ${check.text}${check.ok ? '' : '. Check the figures; you can still save.'}`
            : 'Fill in gross and net pay to check that the payslip adds up.'}
        </p>
      </div>
      {pdfUrl && (
        <aside className="payslip-dialog__pdf" aria-label="Your payslip">
          <a className="link-button" href={pdfUrl} target="_blank" rel="noreferrer">Open the PDF in a new tab</a>
          {pdfLocked && <p className="import-dialog__hint">This PDF is locked, so your browser asks for its password again to show it.</p>}
          <iframe src={`${pdfUrl}#navpanes=0&view=FitH`} title="Your payslip PDF" />
        </aside>
      )}
    </FormDialog>
  );
}

export default function PayslipDialog({ payslip, onSave, onClose }) {
  const [read, setRead] = useState(null);  // { reading, pdfUrl, pdfLocked }
  const pdfUrl = read?.pdfUrl;
  // Let go of the PDF once the dialog closes.
  useEffect(() => () => { if (pdfUrl) URL.revokeObjectURL(pdfUrl); }, [pdfUrl]);

  if (!payslip && !read) {
    return (
      <UploadStep onClose={onClose} onRead={(reading, file, pdfLocked) => setRead({
        // Always opened as a PDF, whatever type the file claims to be.
        reading, pdfLocked, pdfUrl: URL.createObjectURL(new Blob([file], { type: 'application/pdf' })),
      })} />
    );
  }
  return <ReviewStep payslip={payslip} reading={read?.reading} pdfUrl={pdfUrl} pdfLocked={read?.pdfLocked}
    onSave={onSave} onClose={onClose} />;
}
