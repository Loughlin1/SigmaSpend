// Expected yearly return, date of birth and retirement age, with when you retire.
// Shared by the Pay and Purchase check pages.
import { useState } from 'react';
import NumberSetting from './NumberSetting';
import SettingField from './SettingField';
import { retirementDate, yearsUntil } from '../../purchase-check/purchaseMath';

const todayIso = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

function BirthDateInput({ id, value, onCommit }) {
  const [draft, setDraft] = useState(null);
  const shown = draft ?? (value || '');
  const commit = () => {
    if (draft === null) return;
    setDraft(null);
    const next = draft || null;
    if (next !== (value || null) && (next === null || next <= todayIso())) onCommit(next);
  };
  return (
    <input
      id={id}
      type="date"
      className="pc-date"
      max={todayIso()}
      value={shown}
      onChange={e => setDraft(e.target.value)}
      onBlur={commit}
      aria-describedby={`${id}-hint`}
    />
  );
}

export default function PlanningFields({ settings, onSave, idPrefix = 'pc' }) {
  const retireOn = retirementDate(settings.birth_date, settings.retirement_age);
  const yearsLeft = yearsUntil(retireOn);
  const id = (name) => `${idPrefix}-${name}`;

  return (
    <>
      <SettingField id={id('return')} label="Expected yearly return" hint="Average yearly growth, after fees.">
        <NumberSetting
          id={id('return')}
          value={settings.annual_return_pct}
          suffix="%"
          min={-50}
          max={50}
          describedBy={`${id('return')}-hint`}
          onCommit={v => onSave({ annual_return_pct: v })}
        />
      </SettingField>
      <SettingField id={id('birth-date')} label="Date of birth" hint="Only used to count the years to retirement.">
        <BirthDateInput id={id('birth-date')} value={settings.birth_date} onCommit={v => onSave({ birth_date: v })} />
      </SettingField>
      <SettingField id={id('retire-age')} label="Retirement age">
        <NumberSetting
          id={id('retire-age')}
          value={settings.retirement_age}
          suffix="years old"
          min={16}
          max={100}
          integer
          onCommit={v => onSave({ retirement_age: v })}
        />
      </SettingField>
      <p className="pc-settings__retire" aria-live="polite">
        {retireOn
          ? (yearsLeft > 0
            ? <>You retire in <strong>{retireOn.toLocaleDateString('en-GB', { month: 'long', year: 'numeric' })}</strong>, {Number(yearsLeft.toFixed(1))} years from now.</>
            : <>You’ve reached your retirement age.</>)
          : 'Add your date of birth to see when you retire.'}
      </p>
    </>
  );
}
