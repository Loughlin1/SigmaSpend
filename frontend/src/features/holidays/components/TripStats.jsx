// Headline figures across all trips.
import { formatGBP } from '../../dashboard/utils/dashboard';
import { daysBetween, tripStats } from '../holidayUtils';

export default function TripStats({ holidays, today }) {
  const s = tripStats(holidays, today);
  const nextIn = s.next ? daysBetween(today, s.next.start_date) : null;

  return (
    <div className="stat-tiles trip-stats">
      <div className="stat-tile stat-tile--static">
        <span className="stat-tile__label">Trips</span>
        <span className="stat-tile__value">{s.count}</span>
        <span className="stat-tile__meta">
          {s.next
            ? nextIn > 0 ? `Next: ${s.next.name}, in ${nextIn} ${nextIn === 1 ? 'day' : 'days'}` : `${s.next.name} is happening now`
            : 'None coming up'}
        </span>
      </div>
      <div className="stat-tile stat-tile--static">
        <span className="stat-tile__label">Spent on trips in {s.year}</span>
        <span className="stat-tile__value">{formatGBP(s.yearSpend)}</span>
        <span className="stat-tile__meta">{formatGBP(s.allSpend)} on all {s.count} trips</span>
      </div>
      <div className="stat-tile stat-tile--static">
        <span className="stat-tile__label">Average a night</span>
        <span className="stat-tile__value">{s.perNight === null ? '—' : formatGBP(s.perNight)}</span>
        <span className="stat-tile__meta">
          {s.perNight === null ? 'Add dates to trips to see this' : `Across ${s.perNightTrips} ${s.perNightTrips === 1 ? 'trip' : 'trips'} with dates`}
        </span>
      </div>
      <div className="stat-tile stat-tile--static">
        <span className="stat-tile__label">Biggest trip</span>
        <span className="stat-tile__value">{s.biggest ? formatGBP(s.biggest.total_spend) : '—'}</span>
        <span className="stat-tile__meta">{s.biggest ? `${s.biggest.flag ? `${s.biggest.flag} ` : ''}${s.biggest.name}` : 'Nothing spent yet'}</span>
      </div>
    </div>
  );
}
