// What the page works from: pay (from the Pay page), balances (from Investments), and the
// borrowing limits. The account ticks and every field are saved.
import { Link } from 'react-router';
import PlanField from './PlanField';
import { formatGBP, monthLabel } from '../../dashboard/utils/dashboard';
import { dayLabel } from '../../investments/investmentMath';

export default function YourMoney({ plan, p, pay, settings, accounts, chosenIds, spending, starts, fromSale, onSave }) {
  const field = { plan, onSave };
  const gross = Number(settings.monthly_gross_income) || 0;
  const net = Number(settings.monthly_net_income) || 0;
  const moving = p.buyer === 'mover';
  const toggle = (id) => onSave({
    account_ids: chosenIds.includes(id) ? chosenIds.filter(i => i !== id) : [...chosenIds, id],
  });

  return (
    <div className="prop-pair">
      <section className="dash-card" aria-labelledby="prop-income-title">
        <h2 id="prop-income-title" className="dash-card__title">Income and borrowing</h2>
        <dl className="pc-facts pc-facts--plain prop-facts">
          <div><dt>Your pay before tax</dt><dd>{gross ? `${formatGBP(gross * 12)} a year` : 'Not set'}</dd></div>
          <div><dt>Your take-home</dt><dd>{net ? `${formatGBP(net)} a month` : 'Not set'}</dd></div>
        </dl>
        <p className="pc-field__hint prop-source">
          {pay ? `From your pay history, since ${monthLabel(pay.month)}. ` : ''}
          <Link to="/pay">{gross && net ? 'Change it on the Pay page' : 'Add your pay on the Pay page'}</Link>
        </p>
        <div className="prop-fields">
          <PlanField {...field} name="partner_gross_yearly" label="Partner’s yearly pay before tax"
            hint={p.partner_net_monthly > 0 && !(p.partner_gross_yearly > 0) ? 'Add this too: it sets how much you could borrow' : 'If you’re buying together'} />
          <PlanField {...field} name="partner_net_monthly" label="Partner’s monthly take-home"
            hint={p.partner_gross_yearly > 0 && !(p.partner_net_monthly > 0) ? 'Add this too: your comfortable price depends on it' : null} />
          <PlanField {...field} name="debts_monthly" label="Loans and cards a month" hint="Lowers what you can borrow" />
          <PlanField {...field} name="income_multiple" label="Lender’s income multiple" money={false} suffix="× pay" min={1} max={10}
            hint="Around 4.5 is usual; some lenders go higher" />
          <PlanField {...field} name="home_share_pct" label="Most to spend on the home" money={false} suffix="% of pay" min={0} max={100}
            hint="Of take-home, for the mortgage, bills and upkeep. Your choice, not a rule" />
        </div>
      </section>

      <section className="dash-card" aria-labelledby="prop-cash-title">
        <h2 id="prop-cash-title" className="dash-card__title">Savings to put in</h2>
        {accounts.length ? (
          <ul className="prop-accounts" aria-label="Accounts to use">
            {accounts.map(a => (
              <li key={a.id}>
                <label>
                  <input type="checkbox" checked={chosenIds.includes(a.id)} onChange={() => toggle(a.id)} />
                  <span>{a.name}<small>{a.balance_date ? `on ${dayLabel(a.balance_date)}` : ''}</small></span>
                  <strong>{formatGBP(a.balance)}</strong>
                </label>
              </li>
            ))}
          </ul>
        ) : <p className="pay-empty prop-source">No balances yet.</p>}
        <p className="pc-field__hint prop-source">
          Leave out pensions: they can’t pay for a home. <Link to="/investments">Update balances on the Investments page</Link>
        </p>
        <div className="prop-fields">
          {moving && (
            <PlanField {...field} name="sale_proceeds" label="From selling your home" fallback={starts.sale_proceeds}
              hint={fromSale === null ? 'Add your home’s value and mortgage under “I own a home” to work this out, or type it here'
                : plan.sale_proceeds != null ? `Worked out from “I own a home”, it would be ${formatGBP(fromSale)}`
                  : `Its value under “I own a home”, less the mortgage and ${p.selling_costs_pct}% for selling.${
                    fromSale < 0 ? ' It wouldn’t clear the mortgage' : ' Check for a charge to leave your deal early'}`} />
          )}
          <PlanField {...field} name="other_cash" label="Other cash"
            hint={moving ? 'Money in your bank account, or a gift' : 'Money in your bank account, a gift, or what’s left from selling a home'} />
          <PlanField {...field} name="keep_back" label="Keep back for emergencies"
            fallback={starts.keep_back}
            hint={spending
              ? `${plan.keep_back == null ? 'Starts at about three' : 'Three'} months of your spending${plan.keep_back == null ? '' : ` is ${formatGBP(spending.average * 3)}`}`
              : 'Not spent on the home'} />
          <PlanField {...field} name="min_deposit_pct" label="Smallest deposit" money={false} suffix="% of price" min={0} max={100}
            hint={p.min_deposit_pct < 5 ? 'Most lenders want at least 5%' : 'Bigger deposits usually get lower rates'} />
        </div>
      </section>
    </div>
  );
}
