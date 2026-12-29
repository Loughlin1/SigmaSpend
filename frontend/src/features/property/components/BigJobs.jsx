// Big jobs on the home you own, and what to put by each month to be ready for them.
import { useId, useState } from 'react';
import FormDialog from '../../../components/ui/FormDialog';
import PlanField from './PlanField';
import { formatGBP, isMonthKey, monthLabel, shiftMonth } from '../../dashboard/utils/dashboard';
import { durationText } from '../propertyMath';
import { ruleOfThumb } from '../ownMath';

const IDEAS = ['New boiler', 'Roof', 'Windows', 'Kitchen', 'Bathroom', 'Rewiring', 'Decorating', 'Damp or drains', 'Carpets and floors'];
const MOST = 50;

/** An amount typed in, or null if it isn't one. */
function asCost(raw) {
  const text = raw.replace(/[£,\s]/g, '');
  return /^\d+(\.\d{1,2})?$/.test(text) && Number(text) <= 100_000_000 ? Number(text) : null;
}

function JobDialog({ job, thisMonth, onSave, onClose }) {
  const [form, setForm] = useState({
    name: job?.name ?? '', cost: job ? String(job.cost) : '', due: job?.due ?? shiftMonth(thisMonth, 24),
  });
  const [error, setError] = useState(null);
  const ids = { name: useId(), cost: useId(), due: useId(), ideas: useId() };
  const set = (key) => (e) => setForm(f => ({ ...f, [key]: e.target.value }));
  const submit = () => {
    const name = form.name.trim();
    const cost = asCost(form.cost);
    if (!name) { setError('Say what the job is.'); return; }
    if (cost === null) { setError('Enter what it would cost, e.g. 3000.'); return; }
    if (!isMonthKey(form.due) || !form.due.startsWith('20')) { setError('Choose the month you’d need the money.'); return; }
    onSave({ name, cost, due: form.due });
    onClose();
  };

  return (
    <FormDialog title={job ? 'Edit job' : 'Add a big job'} submitLabel={job ? 'Save' : 'Add job'} onClose={onClose} onSubmit={submit} error={error}>
      <div className="import-dialog__field">
        <label htmlFor={ids.name} className="import-dialog__label">Job</label>
        <input id={ids.name} className="import-dialog__control" type="text" maxLength={80} autoComplete="off" list={ids.ideas}
          value={form.name} onChange={set('name')} placeholder="e.g. New boiler" />
        <datalist id={ids.ideas}>{IDEAS.map(i => <option key={i} value={i} />)}</datalist>
      </div>
      <div className="import-dialog__field">
        <label htmlFor={ids.cost} className="import-dialog__label">Cost today (£)</label>
        <input id={ids.cost} className="import-dialog__control" type="text" inputMode="decimal" autoComplete="off" value={form.cost}
          onChange={set('cost')} placeholder="e.g. 3000" />
      </div>
      <div className="import-dialog__field">
        <label htmlFor={ids.due} className="import-dialog__label">Money needed by</label>
        <input id={ids.due} className="import-dialog__control" type="month" value={form.due} onChange={set('due')} />
      </div>
    </FormDialog>
  );
}

/** A finished job: takes what it cost off the money put by. */
function DoneDialog({ job, saved, onSave, onClose }) {
  const id = useId();
  const [paid, setPaid] = useState(String(job.cost));
  const [error, setError] = useState(null);
  const cost = asCost(paid);
  const submit = () => {
    if (cost === null) { setError('Enter what you paid from this money, or 0.'); return; }
    onSave(Math.max(0, saved - cost));
    onClose();
  };
  return (
    <FormDialog title={`${job.name}: done`} submitLabel="Mark as done" onClose={onClose} onSubmit={submit} error={error}>
      <div className="import-dialog__field">
        <label htmlFor={id} className="import-dialog__label">Paid from the money put by (£)</label>
        <input id={id} className="import-dialog__control" type="text" inputMode="decimal" autoComplete="off" value={paid}
          onChange={e => setPaid(e.target.value)} aria-describedby={`${id}-hint`} />
        <p id={`${id}-hint`} className="pay-dialog__hint">
          Takes the job off your list{cost !== null && ` and leaves ${formatGBP(Math.max(0, saved - cost))} of the ${formatGBP(saved)} put by`}.
        </p>
      </div>
    </FormDialog>
  );
}

export default function BigJobs({ plan, p, jobs, thisMonth, onSave }) {
  const [editing, setEditing] = useState(null); // a job's place in the list, or 'new'
  const [finishing, setFinishing] = useState(null); // a job's place in the list
  const list = p.own_jobs ?? [];
  const save = (next) => onSave({ own_jobs: next.length ? next : null });
  const rows = list.map((job, i) => ({ ...job, i })).sort((a, b) => a.due.localeCompare(b.due));
  const monthsOf = Object.fromEntries(jobs.jobs.map(j => [j.due, j.months]));

  return (
    <section className="dash-card" aria-labelledby="own-jobs-title">
      <div className="dash-card__header">
        <div>
          <h2 id="own-jobs-title" className="dash-card__title">Big jobs to save for</h2>
          <p className="dash-card__subtitle">Things that wear out or you plan to change, so they don’t come as a surprise.</p>
        </div>
        {list.length < MOST && <button type="button" className="inlineButton" onClick={() => setEditing('new')}>+ Add job</button>}
      </div>
      {rows.length === 0 ? <p className="pay-empty">No jobs yet. Add the next big one you expect, such as a boiler or roof.</p> : (
        <>
          <p className="inv-headline" aria-live="polite">
            {jobs.shortNow > 0 && <>You need <strong className="pay-down">{formatGBP(jobs.shortNow)}</strong> now for jobs already due. </>}
            {jobs.monthly > 0
              ? <>Put by <strong>{formatGBP(Math.ceil(jobs.monthly))}</strong> a month to have the money ready for each job. {jobs.drives} sets the pace.</>
              : jobs.shortNow === 0 && 'You’ve already put by enough for these.'}
          </p>
          <div className="pay-table-wrap">
            <table className="pay-table">
              <caption className="pay-sr-only">Big jobs</caption>
              <thead>
                <tr>
                  <th scope="col">Job</th><th scope="col">Needed by</th><th scope="col" className="num">Cost</th>
                  <th scope="col"><span className="pay-sr-only">Actions</span></th>
                </tr>
              </thead>
              <tbody>
                {rows.map(job => (
                  <tr key={job.i}>
                    <th scope="row">{job.name}</th>
                    <td>{monthLabel(job.due)} <span className="pay-table__muted">
                      ({monthsOf[job.due] > 0 ? `in ${durationText(monthsOf[job.due])}` : 'due now'})</span></td>
                    <td className="num">{formatGBP(job.cost)}</td>
                    <td className="pay-table__actions">
                      <button type="button" className="inlineButton" aria-label={`Mark ${job.name} as done`} onClick={() => setFinishing(job.i)}>Done</button>
                      <button type="button" className="inlineButton" aria-label={`Edit ${job.name}`} onClick={() => setEditing(job.i)}>Edit</button>
                      <button type="button" className="inlineButton pay-table__remove" aria-label={`Remove ${job.name}`}
                        onClick={() => save(list.filter((_, i) => i !== job.i))}>Remove</button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
      <div className="prop-fields">
        <PlanField plan={plan} onSave={onSave} name="own_jobs_saved" label="Already put by for jobs" />
      </div>
      <p className="pc-field__hint prop-source">
        Costs are at today’s prices.
        {p.own_value > 0 && ` As a check, a common rule of thumb is 1% of your home’s value a year for all upkeep: ${formatGBP(ruleOfThumb(p.own_value))} a month. You have ${formatGBP(p.own_repairs_monthly + jobs.monthly)}, counting small repairs.`}
      </p>
      {finishing !== null && (
        <DoneDialog job={list[finishing]} saved={p.own_jobs_saved} onClose={() => setFinishing(null)}
          onSave={left => {
            const rest = list.filter((_, i) => i !== finishing);
            onSave({ own_jobs: rest.length ? rest : null, own_jobs_saved: left || null });
          }} />
      )}
      {editing !== null && (
        <JobDialog job={editing === 'new' ? null : list[editing]} thisMonth={thisMonth} onClose={() => setEditing(null)}
          onSave={job => save(editing === 'new' ? [...list, job] : list.map((j, i) => (i === editing ? job : j)))} />
      )}
    </section>
  );
}
