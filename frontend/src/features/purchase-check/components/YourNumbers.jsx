// Today's pay, read-only: it comes from the pay history on the Pay page. The investing and
// retirement settings are in their own card under the item (InvestingSettings).
import { Link } from 'react-router';
import { payFigures } from '../../pay/payUtils';
import { formatGBP, monthLabel } from '../../dashboard/utils/dashboard';
import { formatMoney } from '../purchaseMath';

export default function YourNumbers({ settings, pay, error }) {
  const f = payFigures(settings);
  const rows = [
    ['Take-home a month', f.net ? formatGBP(f.net) : 'Not set'],
    ['Before tax a month', f.gross ? formatGBP(f.gross) : 'Not set'],
    ['Hours a month', f.hours ? `${Number(f.hours)} (about ${Number(f.weeklyHours.toFixed(1))} a week)` : 'Not set'],
    ['Hourly pay after tax', f.hourlyNet !== null ? formatMoney(f.hourlyNet) : '—'],
    ['Hourly pay before tax', f.hourlyGross !== null ? formatMoney(f.hourlyGross) : '—'],
  ];

  return (
    <section className="dash-card pc-settings" aria-labelledby="pc-settings-title">
      <header className="dash-card__header">
        <div>
          <h2 id="pc-settings-title" className="dash-card__title">Your numbers</h2>
          <p className="dash-card__subtitle">What the calculator uses.</p>
        </div>
      </header>

      {error && <p className="pc-error" role="alert">{error}</p>}

      <div className="pc-settings__group">
        <h3 className="pc-settings__heading">Pay now</h3>
        <dl className="pc-facts pc-facts--plain" aria-label="Your pay now">
          {rows.map(([label, value]) => (
            <div key={label}><dt>{label}</dt><dd>{value}</dd></div>
          ))}
        </dl>
        <p className="pc-field__hint">
          {pay ? `From your pay history, since ${monthLabel(pay.month)}. ` : 'No pay saved yet. '}
          Use pay you earn by working: leave out interest, rent and other income that doesn’t depend
          on your hours, or your hourly pay will look higher than it is.
        </p>
        <Link to="/pay" className="pc-settings__link">{pay ? 'Change your pay on the Pay page →' : 'Add your pay on the Pay page →'}</Link>
      </div>

    </section>
  );
}
