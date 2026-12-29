// The Property page: buying a home, or looking after one you own. Every field is saved when you
// leave it, and so is which side you were on.
import { useState } from 'react';
import BuyingHome from './BuyingHome';
import OwningHome from './OwningHome';
import ConfirmationModal from '../../../components/ui/ConfirmationModal';
import Toast from '../../../components/ui/Toast';
import usePaySettings from '../../pay/hooks/usePaySettings';
import usePropertyPlan from '../hooks/usePropertyPlan';
import '../../../styles/dashboard.css';
import '../../../styles/budget.css';
import '../../../styles/purchaseCheck.css';
import '../../../styles/pay.css';
import '../../../styles/investments.css';
import '../../../styles/property.css';

const VIEWS = [{ key: 'buy', label: 'I’m buying' }, { key: 'own', label: 'I own a home' }];
const RESETS = {
  buy: 'Every price, fee and choice you’ve changed for buying goes back to its starting value, and the homes you saved are removed.',
  own: 'Everything you’ve entered about the home you own is cleared, including its big jobs.',
};

/** The saved choices belonging to one side of the page. */
const chosenIn = (plan, view) => Object.keys(plan)
  .filter(k => plan[k] !== null && plan[k] !== undefined && k !== 'view' && k.startsWith('own_') === (view === 'own'));

export default function PropertyPlanner({ today }) {
  const { settings, pay, loading: payLoading, error: payError } = usePaySettings(today);
  const { plan, accounts, deposits, spending, loading, error, save, saved, dismissSaved } = usePropertyPlan(today);
  const [confirming, setConfirming] = useState(false);

  if (loading || payLoading) return <p className="dash-card pay-empty" role="status">Loading…</p>;

  const view = plan.view ?? 'buy';
  const chosen = chosenIn(plan, view);
  const reset = () => save(Object.fromEntries(chosen.map(k => [k, null])));

  return (
    <div className="prop-page">
      <div className="segmented prop-views" role="group" aria-label="What to plan">
        {VIEWS.map(v => (
          <button key={v.key} type="button" className="segmented__option" aria-pressed={view === v.key}
            onClick={() => view !== v.key && save({ view: v.key }, { quiet: true })}>
            {v.label}
          </button>
        ))}
      </div>
      {(error || payError) && <p className="pc-error" role="alert">{error || payError}</p>}
      {view === 'own'
        ? <OwningHome plan={plan} spending={spending} settings={settings} today={today} onSave={save} />
        : <BuyingHome plan={plan} accounts={accounts} deposits={deposits} spending={spending} pay={pay} settings={settings} onSave={save} />}
      <div className="prop-foot">
        <p className="pc-field__hint">
          Estimates to help you plan, not financial advice or a mortgage offer.
          {view === 'buy' && ' Lenders also look at your credit history and spending. Tax bands are those published in December 2026, for buyers living in the UK.'}
          {' '}Changes save as you leave each field; empty one to put its starting value back.
        </p>
        {chosen.length > 0 && <button type="button" className="inlineButton" onClick={() => setConfirming(true)}>Reset everything</button>}
      </div>
      <ConfirmationModal
        isOpen={confirming}
        title={view === 'own' ? 'Clear the home you own?' : 'Reset your buying plan?'}
        message={`${RESETS[view]} Your pay and balances aren’t affected.`}
        confirmText="Reset"
        onCancel={() => setConfirming(false)}
        onConfirm={() => { setConfirming(false); reset(); }}
      />
      <Toast message={saved ? 'Saved' : null} duration={2500} onDismiss={dismissSaved} />
    </div>
  );
}
