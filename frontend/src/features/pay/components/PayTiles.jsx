// Today's pay at a glance: take-home, before tax, hourly pay and hours.
import { formatMoney } from '../../purchase-check/purchaseMath';
import { formatGBP, monthLabel } from '../../dashboard/utils/dashboard';
import { payFigures } from '../payUtils';

function Tile({ label, value, sub }) {
  return (
    <div className="stat-tile pay-tile">
      <span className="stat-tile__label">{label}</span>
      <span className="stat-tile__value">{value}</span>
      {sub && <span className="pay-tile__sub">{sub}</span>}
    </div>
  );
}

export default function PayTiles({ pay, change }) {
  const f = payFigures(pay);
  const changeText = change?.netChange
    ? `${change.netChange > 0 ? '▲' : '▼'} ${formatGBP(Math.abs(change.netChange))} (${Math.abs(change.netChangePct).toFixed(1)}%) since ${monthLabel(pay.month, { month: 'short', year: 'numeric' })}`
    : pay ? `Since ${monthLabel(pay.month, { month: 'short', year: 'numeric' })}` : null;

  return (
    <div className="stat-tiles pay-tiles">
      <Tile
        label="Take-home a month"
        value={f.net !== null ? formatGBP(f.net) : '—'}
        sub={changeText ?? 'Add your pay below'}
      />
      <Tile
        label="Before tax a month"
        value={f.gross !== null ? formatGBP(f.gross) : '—'}
        sub={f.deductionsPct !== null
          ? `${formatGBP(f.deductions)} (${f.deductionsPct.toFixed(1)}%) tax and deductions`
          : 'Not set'}
      />
      <Tile
        label="Hourly pay after tax"
        value={formatMoney(f.hourlyNet)}
        sub={f.hourlyGross !== null ? `${formatMoney(f.hourlyGross)} before tax` : f.hours ? null : 'Add your hours to see this'}
      />
      <Tile
        label="Hours a month"
        value={f.hours !== null ? Number(f.hours).toLocaleString('en-GB') : '—'}
        sub={f.weeklyHours !== null ? `About ${Number(f.weeklyHours.toFixed(1))} hours a week` : 'Not set'}
      />
    </div>
  );
}
