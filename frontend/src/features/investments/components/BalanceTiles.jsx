// The latest balances at a glance, and how much you put away a month.
import { formatGBP } from '../../dashboard/utils/dashboard';
import { averagePeriodText, changeSincePrevious, dayLabel, latestBalances } from '../investmentMath';

function Tile({ label, value, sub }) {
  return (
    <div className="stat-tile pay-tile">
      <span className="stat-tile__label">{label}</span>
      <span className="stat-tile__value">{value}</span>
      {sub && <span className="pay-tile__sub">{sub}</span>}
    </div>
  );
}

function changeText(history, key) {
  const change = changeSincePrevious(history, key);
  if (change === null) return null;
  if (change === 0) return `No change since ${dayLabel(history[history.length - 2].date)}`;
  return `${change > 0 ? '▲' : '▼'} ${formatGBP(Math.abs(change))} since ${dayLabel(history[history.length - 2].date)}`;
}

// "▲ £946 since 31 Aug 2026: £800 put in, £146 growth"
function totalText(history) {
  const text = changeText(history, 'total');
  const last = history[history.length - 1];
  if (!text || last?.contributed === null || last?.contributed === undefined) return text;
  const growth = last.growth ?? 0;
  const parts = [`${formatGBP(Math.abs(last.contributed))} ${last.contributed < 0 ? 'taken out' : 'put in'}`];
  if (last.added) parts.push(`${formatGBP(last.added)} in accounts you added`);
  return `${text}: ${parts.join(', ')}, ${growth < 0 ? '−' : ''}${formatGBP(Math.abs(growth))} growth`;
}

export default function BalanceTiles({ history, contributions }) {
  const latest = latestBalances(history);
  const asOf = latest ? `On ${dayLabel(latest.date)}` : 'Add your balances to start';
  const perMonth = contributions.monthly_investing + contributions.monthly_saving;
  return (
    <div className="stat-tiles pay-tiles">
      <Tile
        label="Investments"
        value={latest?.investments !== null && latest?.investments !== undefined ? formatGBP(latest.investments) : '—'}
        sub={changeText(history, 'investments') ?? asOf}
      />
      <Tile
        label="Cash savings"
        value={latest?.savings !== null && latest?.savings !== undefined ? formatGBP(latest.savings) : '—'}
        sub={changeText(history, 'savings') ?? asOf}
      />
      <Tile
        label="Total"
        value={latest ? formatGBP(latest.total) : '—'}
        sub={totalText(history) ?? (latest ? asOf : null)}
      />
      <Tile
        label="Putting away a month"
        value={formatGBP(perMonth)}
        sub={`${formatGBP(contributions.monthly_investing)} invested, ${formatGBP(contributions.monthly_saving)} saved (average ${averagePeriodText(contributions)}, after withdrawals)`}
      />
    </div>
  );
}
