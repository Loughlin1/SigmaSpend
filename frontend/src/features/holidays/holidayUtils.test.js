import { describe, it, expect } from 'vitest';
import {
  flagName, formatTripDates, groupTrips, nights, suggestFlag, tripBreakdown, tripStats, tripTiming,
} from './holidayUtils';

const cat = (period, name, expenses, income = 0) => ({
  period, type: 'category', category_name: name, parent_name: null,
  total_income: income, total_expenses: expenses, net: income - expenses,
});
const sub = (period, name, parent, expenses, income = 0) => ({
  period, type: 'subcategory', category_name: name, parent_name: parent,
  total_income: income, total_expenses: expenses, net: income - expenses,
});

describe('tripBreakdown', () => {
  it('nets income against expenses within a category (e.g. a reimbursement)', () => {
    expect(tripBreakdown([cat('2024-07-01', 'Accommodation', 500, 200)]))
      .toEqual([{ key: 'Accommodation›', name: 'Accommodation', parentName: null, value: 300 }]);
  });

  it('nets a reimbursement that landed on a different day from its expense', () => {
    expect(tripBreakdown([cat('2024-07-01', 'Flights', 400), cat('2024-07-10', 'Flights', 0, 400)])).toEqual([]);
  });

  it('nets a partial reimbursement across days', () => {
    expect(tripBreakdown([cat('2024-07-01', 'Flights', 400), cat('2024-07-10', 'Flights', 0, 150)])[0].value).toBe(250);
  });

  it('lists subcategories under their parent, plus what was filed on the parent itself, largest first', () => {
    const items = tripBreakdown([
      cat('2024-07-01', 'Travel', 500), sub('2024-07-01', 'Hotels', 'Travel', 320), sub('2024-07-02', 'Flights', 'Travel', 150),
      cat('2024-07-02', 'Uncategorized', 12),
    ]);
    expect(items.map(i => [i.parentName, i.name, i.value])).toEqual([
      ['Travel', 'Hotels', 320],
      ['Travel', 'Flights', 150],
      ['Travel', 'Other', 30],
      [null, 'Uncategorised', 12],
    ]);
  });
});

describe('dates and timing', () => {
  const today = '2026-09-20';
  it('counts nights and formats ranges', () => {
    expect(nights('2026-09-19', '2026-09-22')).toBe(3);
    expect(nights('2026-09-19', null)).toBeNull();
    expect(formatTripDates('2026-09-19', '2026-09-22')).toBe('19–22 Sept 2026');
    expect(formatTripDates('2025-12-30', '2026-01-02')).toBe('30 Dec 2025 – 2 Jan 2026');
    expect(formatTripDates(null, null)).toBeNull();
  });

  it('places trips relative to today', () => {
    expect(tripTiming({ start_date: '2026-10-01', end_date: '2026-10-05' }, today)).toBe('upcoming');
    expect(tripTiming({ start_date: '2026-09-19', end_date: '2026-09-22' }, today)).toBe('current');
    expect(tripTiming({ start_date: '2026-03-14', end_date: '2026-03-18' }, today)).toBe('past');
    expect(tripTiming({ start_date: null }, today)).toBe('undated');
  });

  it('groups trips: coming up soonest first, past newest first with undated last', () => {
    const trips = [
      { id: 1, start_date: '2026-03-14', end_date: '2026-03-18' },
      { id: 2, start_date: '2026-12-01', end_date: '2026-12-03' },
      { id: 3, start_date: null },
      { id: 4, start_date: '2026-07-05', end_date: '2026-07-12' },
      { id: 5, start_date: '2026-09-19', end_date: '2026-09-22' },
    ];
    const { ahead, past } = groupTrips(trips, today);
    expect(ahead.map(t => t.id)).toEqual([5, 2]);
    expect(past.map(t => t.id)).toEqual([4, 1, 3]);
  });
});

describe('tripStats', () => {
  it('sums this year, averages per night across dated trips, and finds the biggest', () => {
    const s = tripStats([
      { id: 1, name: 'Lisbon', start_date: '2026-03-14', end_date: '2026-03-18', total_spend: 940 },
      { id: 2, name: 'Rome', start_date: '2025-05-01', end_date: '2025-05-07', total_spend: 1200 },
      { id: 3, name: 'Later', start_date: '2026-12-01', end_date: '2026-12-03', total_spend: 0 },
    ], '2026-09-20');
    expect(s).toMatchObject({ count: 3, yearSpend: 940, yearCount: 2, allSpend: 2140, perNightTrips: 2, upcomingCount: 1 });
    expect(s.perNight).toBeCloseTo(2140 / 10);
    expect(s.biggest.name).toBe('Rome');
    expect(s.next.name).toBe('Later');
  });
});

describe('flags', () => {
  it('names countries and UK nations', () => {
    expect(flagName('🇪🇸')).toBe('Spain');
    expect(flagName('🏴󠁧󠁢󠁳󠁣󠁴󠁿')).toBe('Scotland');
    expect(flagName('')).toBe('');
  });

  it('suggests a flag from the destination', () => {
    expect(suggestFlag('Barcelona, Spain')).toBe('🇪🇸');
    expect(suggestFlag('Edinburgh, Scotland')).toBe('🏴󠁧󠁢󠁳󠁣󠁴󠁿');
    expect(suggestFlag('New York, USA')).toBe('🇺🇸');
    expect(suggestFlag('Somewhere nice')).toBe('');
  });
});
