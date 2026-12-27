// Pick the bank transaction that paid a payslip, or go back to finding it automatically.
import { useEffect, useState } from 'react';
import FormDialog from '../../../components/ui/FormDialog';
import { payslipApi } from '../../../api/client';
import { dayLabel } from '../../investments/investmentMath';
import { errorText, pounds } from '../payslipUtils';

const AUTO = 'auto';

export default function PayslipMatchDialog({ payslip, onChoose, onClose }) {
  const [options, setOptions] = useState(null);
  const [choice, setChoice] = useState(payslip.bank.chosen ? String(payslip.bank.transaction.id) : AUTO);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => {
    let current = true;
    payslipApi.transactions(payslip.id)
      .then(rows => { if (current) setOptions(rows); })
      .catch(() => { if (current) { setOptions([]); setError('Couldn’t load your transactions. Try again.'); } });
    return () => { current = false; };
  }, [payslip.id]);

  const submit = async () => {
    setSaving(true);
    setError(null);
    try {
      await onChoose(choice === AUTO ? null : Number(choice));
      onClose();
    } catch (err) {
      setError(errorText(err, 'Couldn’t save that. Try again.'));
      setSaving(false);
    }
  };

  const radio = (value, children) => (
    <label key={value} className="import-dialog__check">
      <input type="radio" name="payslip-transaction" value={value} checked={choice === value} onChange={() => setChoice(value)} />
      <span>{children}</span>
    </label>
  );

  return (
    <FormDialog title="Which transaction is this pay?" onClose={onClose} onSubmit={submit} saving={saving} error={error}>
      <p className="pay-dialog__intro">
        Net pay of <strong>{pounds(payslip.net_pay)}</strong> on {dayLabel(payslip.pay_date)}. These are the payments in
        within a month of it, closest amount first.
      </p>
      <div className="payslip-match" role="radiogroup" aria-label="Transaction">
        {radio(AUTO, 'Find it automatically')}
        {options === null && <p className="pay-empty">Loading…</p>}
        {options?.map(t => radio(String(t.id), (
          <>
            <strong>{pounds(t.amount)}</strong> on {dayLabel(t.date)}
            <span className="payslip-table__sub">{t.description}{t.account_name ? ` · ${t.account_name}` : ''}</span>
          </>
        )))}
        {options?.length === 0 && !error && (
          <p className="pay-empty">No money came in around then. Import that month’s statement and it’ll be matched for you.</p>
        )}
      </div>
    </FormDialog>
  );
}
