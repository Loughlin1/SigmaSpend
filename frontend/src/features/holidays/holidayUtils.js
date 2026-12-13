// Pure helpers behind the Holidays page. Dates are ISO "YYYY-MM-DD" strings.

const DAY = 86400000;
const toUtc = (iso) => Date.UTC(Number(iso.slice(0, 4)), Number(iso.slice(5, 7)) - 1, Number(iso.slice(8, 10)));

export const todayIso = (date = new Date()) =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;

/** Nights between start and end, or null without both dates. */
export function nights(start, end) {
  if (!start || !end) return null;
  return Math.max(0, Math.round((toUtc(end) - toUtc(start)) / DAY));
}

export const daysBetween = (from, to) => Math.round((toUtc(to) - toUtc(from)) / DAY);

/** Where a trip sits relative to today: 'current', 'upcoming', 'past' or 'undated'. */
export function tripTiming(holiday, today) {
  const { start_date: start, end_date: end } = holiday;
  if (!start) return 'undated';
  if (start > today) return 'upcoming';
  if ((end ?? start) >= today) return 'current';
  return 'past';
}

export function formatTripDates(start, end) {
  const fmt = (iso, withYear) => new Date(toUtc(iso)).toLocaleDateString('en-GB', {
    day: 'numeric', month: 'short', ...(withYear ? { year: 'numeric' } : {}), timeZone: 'UTC',
  });
  if (!start && !end) return null;
  if (!end || start === end) return fmt(start ?? end, true);
  if (!start) return `Until ${fmt(end, true)}`;
  const sameYear = start.slice(0, 4) === end.slice(0, 4);
  if (start.slice(0, 7) === end.slice(0, 7)) return `${Number(start.slice(8, 10))}–${fmt(end, true)}`;
  return `${fmt(start, !sameYear)} – ${fmt(end, true)}`;
}

/** Upcoming and current trips soonest first; past trips newest first, undated last. */
export function groupTrips(holidays, today) {
  const ahead = [];
  const past = [];
  holidays.forEach(h => {
    const timing = tripTiming(h, today);
    (timing === 'upcoming' || timing === 'current' ? ahead : past).push(h);
  });
  ahead.sort((a, b) => a.start_date.localeCompare(b.start_date));
  past.sort((a, b) => (b.start_date ?? '').localeCompare(a.start_date ?? ''));
  return { ahead, past };
}

/**
 * Spending per category for one trip, from the summary endpoint grouped by day.
 * A reimbursement can land on a different day from its expense, so amounts are combined
 * across every day first, and only then are categories that net out to nothing dropped.
 * Returns [{ key, name, parentName, value }] largest first.
 */
export function tripBreakdown(rows = []) {
  const spend = (r) => -(Number(r.net) || 0);
  const parents = {};
  const subs = {};
  const subsByParent = {};
  rows.forEach(r => {
    if (r.type === 'category') parents[r.category_name] = (parents[r.category_name] || 0) + spend(r);
    if (r.type === 'subcategory') {
      const parent = r.parent_name && r.parent_name !== r.category_name ? r.parent_name : null;
      const key = `${parent ?? ''}›${r.category_name}`;
      subs[key] = subs[key] ?? { key, name: r.category_name, parentName: parent, value: 0 };
      subs[key].value += spend(r);
      if (parent) subsByParent[parent] = (subsByParent[parent] || 0) + spend(r);
    }
  });

  const items = Object.values(subs).filter(s => s.value > 0.01);
  Object.entries(parents).forEach(([name, total]) => {
    if (!(total > 0.01)) return;
    const direct = total - (subsByParent[name] || 0);
    if (direct > 0.01) {
      const hasSubs = name in subsByParent;
      items.push({
        key: `${name}›`,
        name: name === 'Uncategorized' ? 'Uncategorised' : hasSubs ? 'Other' : name,
        parentName: hasSubs ? name : null,
        value: direct,
      });
    }
  });
  return items
    .map(i => ({ ...i, value: Math.round(i.value * 100) / 100 }))
    .sort((a, b) => b.value - a.value);
}

/** Headline figures across all trips. */
export function tripStats(holidays, today) {
  const year = today.slice(0, 4);
  const spend = (h) => Number(h.total_spend) || 0;
  const thisYear = holidays.filter(h => h.start_date?.startsWith(year));
  const dated = holidays.filter(h => spend(h) > 0 && nights(h.start_date, h.end_date) > 0);
  const totalNights = dated.reduce((s, h) => s + nights(h.start_date, h.end_date), 0);
  const { ahead } = groupTrips(holidays, today);
  const biggest = holidays.reduce((best, h) => (spend(h) > spend(best ?? { total_spend: 0 }) ? h : best), null);
  return {
    count: holidays.length,
    next: ahead[0] ?? null,
    upcomingCount: ahead.length,
    year,
    yearSpend: thisYear.reduce((s, h) => s + spend(h), 0),
    yearCount: thisYear.length,
    allSpend: holidays.reduce((s, h) => s + spend(h), 0),
    perNight: totalNights > 0 ? dated.reduce((s, h) => s + spend(h), 0) / totalNights : null,
    perNightTrips: dated.length,
    biggest,
  };
}

/* ── Flags ─────────────────────────────────────────────────── */

export const FLAGS = [
  '🇬🇧','🇺🇸','🇫🇷','🇪🇸','🇮🇹','🇩🇪','🇵🇹','🇬🇷','🇳🇱','🇧🇪',
  '🇨🇭','🇦🇹','🇸🇪','🇳🇴','🇩🇰','🇫🇮','🇵🇱','🇨🇿','🇭🇷','🇸🇮',
  '🇷🇴','🇧🇬','🇭🇺','🇸🇰','🇲🇹','🇨🇾','🇮🇪','🇮🇸','🇹🇷','🇲🇦',
  '🇹🇳','🇪🇬','🇿🇦','🇰🇪','🇹🇭','🇯🇵','🇰🇷','🇨🇳','🇮🇳','🇦🇪',
  '🇮🇱','🇯🇴','🇲🇽','🇧🇷','🇦🇷','🇨🇴','🇵🇪','🇨🇺','🇨🇦','🇦🇺',
  '🇳🇿','🇫🇯','🇲🇻','🇧🇦','🇲🇪','🇷🇸','🇦🇱','🇲🇰','🇺🇦','🇱🇻',
  '🇦🇩','🇦🇲','🇦🇿','🇧🇾','🇪🇪','🇬🇪','🇬🇮','🇬🇬','🇮🇲','🇯🇪',
  '🇱🇮','🇱🇹','🇱🇺','🇲🇩','🇲🇨','🇷🇺','🇸🇲','🇻🇦','🇦🇬','🇦🇮',
  '🇦🇼','🇧🇸','🇧🇧','🇧🇿','🇧🇲','🇧🇴','🇧🇶','🇻🇬','🇰🇾','🇨🇱',
  '🇨🇷','🇨🇼','🇩🇲','🇩🇴','🇪🇨','🇸🇻','🇫🇰','🇬🇫','🇬🇱','🇬🇩',
  '🇬🇵','🇬🇹','🇬🇾','🇭🇹','🇭🇳','🇯🇲','🇲🇶','🇲🇸','🇳🇮','🇵🇦',
  '🇵🇾','🇵🇷','🇧🇱','🇰🇳','🇱🇨','🇲🇫','🇵🇲','🇻🇨','🇸🇽','🇸🇷',
  '🇹🇹','🇹🇨','🇺🇾','🇻🇮','🇻🇪','🇦🇫','🇧🇩','🇧🇭','🇧🇹','🇧🇳',
  '🇰🇭','🇭🇰','🇮🇩','🇮🇷','🇮🇶','🇰🇿','🇰🇬','🇱🇦','🇱🇧','🇲🇴',
  '🇲🇾','🇲🇳','🇲🇲','🇳🇵','🇴🇲','🇵🇰','🇵🇸','🇵🇭','🇶🇦','🇸🇦',
  '🇸🇬','🇱🇰','🇸🇾','🇹🇼','🇹🇯','🇹🇱','🇹🇲','🇺🇿','🇻🇳','🇾🇪',
  '🇩🇿','🇦🇴','🇧🇮','🇧🇯','🇧🇼','🇧🇫','🇨🇲','🇨🇻','🇨🇫','🇹🇩',
  '🇰🇲','🇨🇬','🇨🇩','🇨🇮','🇩🇯','🇬🇶','🇪🇷','🇸🇿','🇪🇹','🇬🇦',
  '🇬🇲','🇬🇭','🇬🇳','🇬🇼','🇱🇸','🇱🇷','🇱🇾','🇲🇬','🇲🇼','🇲🇱',
  '🇲🇷','🇲🇺','🇾🇹','🇲🇿','🇳🇦','🇳🇪','🇳🇬','🇷🇪','🇷🇼','🇸🇭',
  '🇸🇹','🇸🇳','🇸🇨','🇸🇱','🇸🇴','🇸🇸','🇸🇩','🇹🇿','🇹🇬','🇺🇬',
  '🇪🇭','🇿🇲','🇿🇼','🇦🇸','🇨🇰','🇬🇺','🇰🇮','🇲🇭','🇫🇲','🇳🇷',
  '🇳🇨','🇳🇺','🇲🇵','🇵🇼','🇵🇬','🇵🇳','🇼🇸','🇸🇧','🇹🇰','🇹🇴',
  '🇹🇻','🇻🇺','🇼🇫','🇦🇶','🇧🇻','🇨🇨','🇨🇽','🇭🇲','🇮🇴','🇳🇫',
  '🇬🇸','🇹🇫','🏴󠁧󠁢󠁥󠁮󠁧󠁿','🏴󠁧󠁢󠁳󠁣󠁴󠁿','🏴󠁧󠁢󠁷󠁬󠁳󠁿'
];

const SUBDIVISIONS = { gbeng: 'England', gbsct: 'Scotland', gbwls: 'Wales' };
let regionNames;

/** The country (or UK nation) a flag emoji stands for, e.g. 🇪🇸 → "Spain". */
export function flagName(flag) {
  if (!flag) return '';
  const points = [...flag].map(c => c.codePointAt(0));
  if (points[0] === 0x1F3F4) {
    const tag = points.slice(1).filter(p => p >= 0xE0061 && p <= 0xE007A).map(p => String.fromCharCode(p - 0xE0000)).join('');
    return SUBDIVISIONS[tag] ?? '';
  }
  const code = points.filter(p => p >= 0x1F1E6 && p <= 0x1F1FF).map(p => String.fromCharCode(p - 0x1F1E6 + 65)).join('');
  if (code.length !== 2) return '';
  try {
    regionNames ??= new Intl.DisplayNames(['en-GB'], { type: 'region' });
    return regionNames.of(code) ?? code;
  } catch {
    return code;
  }
}

const ALIASES = {
  uk: '🇬🇧', 'great britain': '🇬🇧', britain: '🇬🇧', usa: '🇺🇸', us: '🇺🇸', america: '🇺🇸',
  'united states of america': '🇺🇸', holland: '🇳🇱', 'czech republic': '🇨🇿', uae: '🇦🇪',
};

/** A flag for a destination such as "Barcelona, Spain", or '' if none is recognised. */
export function suggestFlag(destination) {
  if (!destination) return '';
  const parts = destination.split(/[,/–-]/).map(p => p.trim().toLowerCase()).filter(Boolean).reverse();
  for (const part of parts) {
    if (ALIASES[part]) return ALIASES[part];
    const match = FLAGS.find(f => flagName(f).toLowerCase() === part);
    if (match) return match;
  }
  return '';
}
