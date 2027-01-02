// src/components/ImportStatementDialog.jsx
//
// "Import statement" pop-up, available from every page. Step 1 uploads one or more
// statement files to an account, with a bar for each stage while it runs; step 2 shows what
// was imported and links straight to the transactions to review.
import { useEffect, useId, useRef, useState } from 'react';
import { Link } from 'react-router';
import { ingestionApi } from '../api/client';
import { transactionsUrl } from '../app/navigation';
import ImportProgress from './ImportProgress';
import { isBackdropPress } from './ui/backdrop';
import '../styles/forms.css';
import '../styles/importDialog.css';

// Names one import so its progress can be followed. It only has to differ from any other running.
const newImportId = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;

const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

export default function ImportStatementDialog({ isOpen, onClose, accounts = [], onImported }) {
  const [files, setFiles] = useState([]);
  const [inputKey, setInputKey] = useState(0);
  const [accountId, setAccountId] = useState('');
  const [importId, setImportId] = useState(null); // set while an import runs
  const loading = importId !== null;
  const [error, setError] = useState('');
  const [touched, setTouched] = useState(false);
  const [result, setResult] = useState(null); // { metrics, accountId, fileCount, importBatch }

  const titleId = useId();
  const firstFieldRef = useRef(null);

  // Focus the first field on open, and give focus back to whatever opened it on close.
  useEffect(() => {
    if (!isOpen) return undefined;
    const previouslyFocused = document.activeElement;
    firstFieldRef.current?.focus();
    return () => previouslyFocused?.focus?.();
  }, [isOpen]);

  // Escape closes, unless an upload is running.
  useEffect(() => {
    if (!isOpen) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape' && !loading) { e.preventDefault(); onClose(); }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [isOpen, loading, onClose]);

  if (!isOpen) return null;

  const resetForm = () => {
    setFiles([]);
    setInputKey(k => k + 1);
    setTouched(false);
    setError('');
    setResult(null);
  };

  const close = () => {
    if (loading) return;
    resetForm();
    onClose();
  };

  const handleUpload = async (e) => {
    e.preventDefault();
    setTouched(true);
    if (files.length === 0 || !accountId) return;

    setError('');
    const id = newImportId();
    setImportId(id);
    try {
      const response = await ingestionApi.uploadStatement(files, accountId, id);
      const m = response?.summary || response?.data || response || {};
      setResult({
        accountId,
        fileCount: files.length,
        // Tags just the rows this upload added, so the links below open only those.
        importBatch: m.import_batch || null,
        metrics: {
          added: m.added ?? 0,
          skipped: m.skipped ?? 0,
          categorized: m.categorized ?? 0,
          uncategorized: m.uncategorized ?? 0,
          errors: m.errors ?? 0,
          suggested: m.suggested ?? 0,
          flagged: m.flagged ?? 0,
        },
      });
      onImported?.();
    } catch (err) {
      const detail = err.response?.data?.detail || err.response?.data?.message || err.message || 'Failed to upload statement.';
      setError(typeof detail === 'string' ? detail : JSON.stringify(detail));
    } finally {
      setImportId(null);
    }
  };

  const accountName = (id) => accounts.find(a => String(a.id) === String(id))?.account_name || 'this account';

  const renderForm = () => (
    <form onSubmit={handleUpload} className="import-dialog__form" noValidate hidden={loading}>
      <label className="import-dialog__field">
        <span className="import-dialog__label">Account</span>
        <select
          ref={firstFieldRef}
          value={accountId}
          onChange={(e) => { setAccountId(e.target.value); setTouched(false); }}
          className={`import-dialog__control${touched && !accountId ? ' import-dialog__control--invalid' : ''}`}
          disabled={loading}
        >
          <option value="">Select account…</option>
          {accounts.map(a => (
            <option key={a.id} value={a.id}>{a.account_name} ({a.bank_name})</option>
          ))}
        </select>
        {touched && !accountId && <span className="import-dialog__hint--error">Please select an account</span>}
        {accounts.length === 0 && (
          <span className="import-dialog__hint">
            No accounts yet. <Link to="/settings/accounts" onClick={close}>Add one in Settings</Link>.
          </span>
        )}
      </label>

      <label className="import-dialog__field">
        <span className="import-dialog__label">Statement files (CSV or PDF)</span>
        <input
          key={inputKey}
          type="file"
          accept=".csv,.pdf"
          multiple
          onChange={(e) => { setFiles(Array.from(e.target.files)); setTouched(false); }}
          className={`import-dialog__control${touched && files.length === 0 ? ' import-dialog__control--invalid' : ''}`}
          disabled={loading}
        />
        {touched && files.length === 0 && <span className="import-dialog__hint--error">Please select at least one file</span>}
      </label>

      {error && <div className="form__error" role="alert">{error}</div>}

      <div className="import-dialog__actions">
        <button type="button" className="inlineButton" onClick={close} disabled={loading}>Cancel</button>
        <button type="submit" className="button" disabled={loading}>
          {`Import${files.length > 1 ? ` ${files.length} files` : ''}`}
        </button>
      </div>
    </form>
  );

  const renderResult = () => {
    const { metrics, fileCount, importBatch } = result;
    // With an import batch the links open only what was just imported; without one
    // (nothing was added) they fall back to the whole account.
    const scope = importBatch
      ? { account_id: result.accountId, import_batch: importBatch }
      : { account_id: result.accountId };
    const stats = [
      { label: 'Added', value: metrics.added, tone: 'good' },
      { label: 'Categorised by rules', value: metrics.categorized },
      { label: 'Uncategorised', value: metrics.uncategorized, tone: metrics.uncategorized ? 'warn' : undefined },
      ...(metrics.suggested ? [{ label: 'With a suggested category', value: metrics.suggested }] : []),
      ...(metrics.flagged ? [{ label: 'Worth checking', value: metrics.flagged, tone: 'warn' }] : []),
      { label: 'Skipped (duplicates)', value: metrics.skipped },
      { label: 'Errors', value: metrics.errors, tone: metrics.errors ? 'bad' : undefined },
    ];
    return (
      <div className="import-dialog__result">
        <p className="import-dialog__summary">
          Imported {plural(fileCount, 'file')} into <strong>{accountName(result.accountId)}</strong>.
        </p>
        <dl className="import-dialog__stats">
          {stats.map(s => (
            <div key={s.label} className={`import-dialog__stat${s.tone ? ` import-dialog__stat--${s.tone}` : ''}`}>
              <dt>{s.label}</dt>
              <dd>{s.value}</dd>
            </div>
          ))}
        </dl>

        <div className="import-dialog__actions">
          <button type="button" className="inlineButton" onClick={resetForm}>Import another</button>
          <Link
            className={`${importBatch && !metrics.uncategorized ? 'button' : 'inlineButton'} import-dialog__link`}
            to={transactionsUrl(scope)}
            onClick={close}
          >
            {importBatch ? `View ${plural(metrics.added, 'imported transaction')}` : 'View transactions'}
          </Link>
          {importBatch && metrics.uncategorized > 0 && (
            <Link
              className="button import-dialog__link"
              to={transactionsUrl({ ...scope, category: 'Uncategorized' })}
              onClick={close}
            >
              Categorise {metrics.uncategorized} uncategorised
            </Link>
          )}
        </div>
      </div>
    );
  };

  let title = 'Import bank statement';
  if (loading) title = `Importing into ${accountName(accountId)}`;
  else if (result) title = 'Import complete';

  return (
    <div className="import-dialog__backdrop" onMouseDown={(e) => { if (isBackdropPress(e)) close(); }}>
      <div className="import-dialog" role="dialog" aria-modal="true" aria-labelledby={titleId}>
        <div className="import-dialog__header">
          <h2 id={titleId} className="import-dialog__title">{title}</h2>
          <button type="button" className="import-dialog__close" aria-label="Close" onClick={close} disabled={loading}>×</button>
        </div>
        {/* The form is only hidden while importing, so the chosen files are still there if it fails. */}
        {result ? renderResult() : renderForm()}
        {loading && <ImportProgress importId={importId} fileCount={files.length} />}
      </div>
    </div>
  );
}
