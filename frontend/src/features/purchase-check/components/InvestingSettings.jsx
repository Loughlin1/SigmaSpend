// Expected yearly return, date of birth and retirement age, used for "Missed growth by
// retirement". Once set, they fold into one sentence with a Change button; with no date of
// birth yet, the fields are shown open. Each field is saved when you leave it.
import { useState } from 'react';
import PlanningFields from '../../pay/components/PlanningFields';
import { retirementDate, yearsUntil } from '../purchaseMath';

const monthYear = (d) => d.toLocaleDateString('en-GB', { month: 'long', year: 'numeric' });

function Summary({ settings }) {
  const pct = Number(settings.annual_return_pct);
  const retireOn = retirementDate(settings.birth_date, settings.retirement_age);
  const years = yearsUntil(retireOn);
  return (
    <p className="pc-planning__summary">
      Money grows at <strong>{Number.isFinite(pct) ? `${pct}%` : '—'} a year</strong>
      {years > 0
        ? <> until you retire at <strong>{settings.retirement_age}</strong> in <strong>{monthYear(retireOn)}</strong>, {Number(years.toFixed(1))} years from now.</>
        : <>. You’ve reached your retirement age of {settings.retirement_age}.</>}
    </p>
  );
}

export default function InvestingSettings({ settings, onSave }) {
  const [editing, setEditing] = useState(false);
  const isSet = Boolean(settings.birth_date && settings.retirement_age);
  const open = editing || !isSet;

  return (
    <section className="dash-card pc-planning" aria-labelledby="pc-planning-title">
      <div className="pc-planning__head">
        <h2 id="pc-planning-title" className="dash-card__title">Investing and retirement</h2>
        {isSet && (
          <button
            type="button"
            className="link-button"
            aria-expanded={open}
            aria-controls="pc-planning-fields"
            onClick={() => setEditing(e => !e)}
          >
            {editing ? 'Done' : 'Change'}
          </button>
        )}
      </div>
      {isSet && <Summary settings={settings} />}
      {open && (
        <div id="pc-planning-fields" className="pc-planning__fields">
          <PlanningFields settings={settings} onSave={onSave} />
        </div>
      )}
      {open && <p className="pc-field__hint pc-planning__saved">Used for missed growth by retirement. Each field is saved when you leave it.</p>}
    </section>
  );
}
