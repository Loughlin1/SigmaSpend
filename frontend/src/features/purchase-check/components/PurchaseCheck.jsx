// The Purchase check calculator: what an item costs in hours of work, in investment
// growth given up by retirement, and per use.
import { useState } from 'react';
import YourNumbers from './YourNumbers';
import InvestingSettings from './InvestingSettings';
import usePaySettings from '../../pay/hooks/usePaySettings';
import {
  USE_FREQUENCIES, hourlyRates, hoursToEarn, workingDays, preTaxEquivalent,
  retirementDate, yearsUntil, futureValue, costPerUse,
  formatHours, formatDays, formatMoney,
} from '../purchaseMath';
import '../../../styles/dashboard.css';
import '../../../styles/budget.css';
import '../../../styles/purchaseCheck.css';

const PRICE = /^\d*\.?\d{0,2}$/;
const YEARS = /^\d*\.?\d*$/;

function ResultCard({ icon, title, value, caption, children, missing }) {
  return (
    <article className="dash-card pc-result">
      <h3 className="pc-result__title"><span aria-hidden="true">{icon}</span> {title}</h3>
      {missing ? (
        <p className="pc-result__missing">{missing}</p>
      ) : (
        <>
          <p className="pc-result__value">{value}</p>
          {caption && <p className="pc-result__caption">{caption}</p>}
          {children}
        </>
      )}
    </article>
  );
}

function WorkTime({ price, settings }) {
  const rates = hourlyRates({
    monthlyNet: settings.monthly_net_income,
    monthlyGross: settings.monthly_gross_income,
    monthlyHours: settings.monthly_hours,
  });
  const hours = hoursToEarn(price, rates.afterTax);
  const days = workingDays(hours, settings.monthly_hours);
  const gross = preTaxEquivalent(price, {
    monthlyNet: settings.monthly_net_income, monthlyGross: settings.monthly_gross_income,
  });

  return (
    <ResultCard
      icon="⏱"
      title="Time at work"
      value={formatHours(hours)}
      caption={days !== null ? `About ${formatDays(days)} of work to pay for it` : null}
      missing={hours === null ? 'Add your take-home pay and the hours you work on the Pay page to see this.' : null}
    >
      <dl className="pc-facts">
        <div><dt>Pay after tax</dt><dd>{formatMoney(rates.afterTax)}/hr</dd></div>
        <div>
          <dt>Pay before tax</dt>
          <dd>{rates.beforeTax !== null ? `${formatMoney(rates.beforeTax)}/hr` : 'Not set'}</dd>
        </div>
        {gross !== null && (
          <div><dt>Earned before tax</dt><dd>{formatMoney(gross)}</dd></div>
        )}
      </dl>
      <p className="pc-result__note">
        Based on the pay you earn by working. If your take-home includes interest, rent or other
        income, this will be fewer hours than it really takes.
      </p>
    </ResultCard>
  );
}

function MissedGrowth({ price, settings }) {
  const retireOn = retirementDate(settings.birth_date, settings.retirement_age);
  const years = yearsUntil(retireOn);
  const rate = Number(settings.annual_return_pct ?? 7);
  const value = futureValue(price, rate, years);
  const { afterTax } = hourlyRates({ monthlyNet: settings.monthly_net_income, monthlyHours: settings.monthly_hours });

  let missing = null;
  if (!retireOn) missing = 'Add your date of birth to see what this money could grow to by the time you retire.';
  else if (years === 0) missing = 'You’ve reached your retirement age, so there’s no growth to miss.';

  const roundedYears = years !== null ? Number(years.toFixed(1)) : null;
  return (
    <ResultCard
      icon="📈"
      title="Missed growth by retirement"
      value={formatMoney(value)}
      caption={value !== null ? `If you invested it instead at ${rate}% a year for ${roundedYears} years` : null}
      missing={missing}
    >
      {value !== null && (
        <dl className="pc-facts">
          <div><dt>Growth you’d give up</dt><dd>{formatMoney(value - Number(price))}</dd></div>
          <div><dt>Times the price</dt><dd>{(value / Number(price)).toFixed(1)}×</dd></div>
          {afterTax !== null && (
            <div><dt>In hours of work</dt><dd>{formatHours(value / afterTax)}</dd></div>
          )}
        </dl>
      )}
      {value !== null && (
        <p className="pc-result__note">
          A simple estimate: growth compounded once a year, before inflation and tax.
        </p>
      )}
    </ResultCard>
  );
}

function CostPerUse({ price, years, frequency }) {
  const freq = USE_FREQUENCIES.find(f => f.key === frequency) ?? USE_FREQUENCIES[0];
  const result = costPerUse(price, years, freq.perYear);
  const uses = result ? Math.round(result.uses) : 0;
  return (
    <ResultCard
      icon="🔁"
      title="Cost per use"
      value={result ? formatMoney(result.perUse) : '—'}
      caption={result
        ? `${uses.toLocaleString('en-GB')} ${uses === 1 ? 'use' : 'uses'} over ${Number(years)} ${Number(years) === 1 ? 'year' : 'years'} (${freq.label.toLowerCase()})`
        : null}
      missing={result ? null : 'Enter how many years you expect to use it.'}
    >
      {result && (
        <dl className="pc-facts">
          <div><dt>Per month</dt><dd>{formatMoney(result.perMonth)}</dd></div>
          <div><dt>Per year</dt><dd>{formatMoney(result.perYear)}</dd></div>
        </dl>
      )}
    </ResultCard>
  );
}

export default function PurchaseCheck({ today }) {
  const {
    settings, pay, loading, error, saveSettings,
  } = usePaySettings(today);
  const [price, setPrice] = useState('');
  const [years, setYears] = useState('3');
  const [frequency, setFrequency] = useState('weekly');

  const priceNum = Number(price);
  const hasPrice = price !== '' && priceNum > 0;

  return (
    <div className={`pc-layout${loading ? ' budget-page__loading' : ''}`}>
      <div className="pc-main">
        <section className="dash-card pc-item" aria-labelledby="pc-item-title">
          <h2 id="pc-item-title" className="dash-card__title">What are you thinking of buying?</h2>
          <div className="pc-item__fields">
            <div className="pc-field pc-field--price">
              <label htmlFor="pc-price" className="pc-field__label">Price</label>
              <span className="money-input pc-price">
                <span className="money-input__prefix" aria-hidden="true">£</span>
                <input
                  id="pc-price"
                  type="text"
                  inputMode="decimal"
                  autoComplete="off"
                  placeholder="0.00"
                  value={price}
                  onChange={e => { if (PRICE.test(e.target.value)) setPrice(e.target.value); }}
                />
              </span>
            </div>
            <div className="pc-field">
              <label htmlFor="pc-years" className="pc-field__label">Years you’ll use it</label>
              <span className="money-input pc-number">
                <input
                  id="pc-years"
                  type="text"
                  inputMode="decimal"
                  autoComplete="off"
                  value={years}
                  onChange={e => { if (YEARS.test(e.target.value)) setYears(e.target.value); }}
                />
                <span className="pc-number__suffix" aria-hidden="true">years</span>
              </span>
            </div>
            <div className="pc-field">
              <label htmlFor="pc-frequency" className="pc-field__label">How often you’ll use it</label>
              <select id="pc-frequency" className="pc-select" value={frequency} onChange={e => setFrequency(e.target.value)}>
                {USE_FREQUENCIES.map(f => <option key={f.key} value={f.key}>{f.label}</option>)}
              </select>
            </div>
          </div>
        </section>

        <InvestingSettings settings={settings} onSave={saveSettings} />

        {hasPrice ? (
          <div className="pc-results" aria-live="polite">
            <WorkTime price={priceNum} settings={settings} />
            <MissedGrowth price={priceNum} settings={settings} />
            <CostPerUse price={priceNum} years={years} frequency={frequency} />
          </div>
        ) : (
          <p className="dash-card pc-empty">
            Enter a price to see how many hours of work it costs, what the money could grow to by
            retirement, and what you’d pay each time you use it.
          </p>
        )}
      </div>

      <YourNumbers
        settings={settings}
        pay={pay}
        error={error}
      />
    </div>
  );
}
