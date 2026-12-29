// One number you can change on the Property page. Empty it to go back to the starting value.
import { useId } from 'react';
import NumberSetting from '../../pay/components/NumberSetting';
import SettingField from '../../pay/components/SettingField';
import { DEFAULTS } from '../propertyMath';

const MONEY = { prefix: '£', min: 0, max: 100_000_000, grouped: true };

export function PlanNumber({ id, name, plan, onSave, label, money = true, fallback, describedBy, ...limits }) {
  const start = fallback ?? DEFAULTS[name];
  return (
    <NumberSetting
      id={id} label={label} value={plan[name] ?? start} allowEmpty describedBy={describedBy}
      {...(money ? MONEY : {})} {...limits}
      onCommit={v => onSave({ [name]: v === start ? null : v })}
    />
  );
}

export default function PlanField({ label, hint, ...rest }) {
  const id = useId();
  return (
    <SettingField id={id} label={label} hint={hint}>
      <PlanNumber id={id} describedBy={hint ? `${id}-hint` : undefined} {...rest} />
    </SettingField>
  );
}
