// src/features/investments/investmentMath.js
// Pure calculations for the Investments page.

const toNumber = (v) => {
  const n = Number(v);
  return v === null || v === undefined || v === '' || !Number.isFinite(n) ? 0 : n;
};

/** The monthly rate that compounds to `annualPct` over a year. */
export function monthlyRate(annualPct) {
  return (1 + toNumber(annualPct) / 100) ** (1 / 12) - 1;
}

/**
 * Projected balances at the end of each year, starting with today (year 0).
 * Each month the balance earns its monthly rate, then that month's contribution is added.
 * Investments grow at `returnPct` a year; cash savings at `interestPct`.
 * A negative contribution takes money out, stopping when the balance reaches £0.
 * `putIn` is what you have today plus every contribution; `growth` is the rest.
 */
export function project({
  investments = 0, savings = 0, monthlyInvesting = 0, monthlySaving = 0,
  returnPct = 7, interestPct = 0, years = 10,
}) {
  const rInv = monthlyRate(returnPct);
  const rSav = monthlyRate(interestPct);
  const addInv = toNumber(monthlyInvesting);
  const addSav = toNumber(monthlySaving);
  let inv = toNumber(investments);
  let sav = toNumber(savings);
  let putIn = inv + sav;
  const point = (year) => ({
    year, investments: inv, savings: sav, total: inv + sav, putIn, growth: inv + sav - putIn,
  });
  const points = [point(0)];
  const span = Math.max(0, Math.round(toNumber(years)));
  for (let year = 1; year <= span; year += 1) {
    for (let m = 0; m < 12; m += 1) {
      const grownInv = inv * (1 + rInv);
      const grownSav = sav * (1 + rSav);
      inv = Math.max(0, grownInv + addInv);
      sav = Math.max(0, grownSav + addSav);
      putIn += (inv - grownInv) + (sav - grownSav);
    }
    points.push(point(year));
  }
  return points;
}

/** Years to show in the projection table: 1, 5, 10, 15, 20… up to `years`, always ending on `years`. */
export function milestoneYears(years) {
  const span = Math.max(0, Math.round(toNumber(years)));
  const picks = new Set([1, ...Array.from({ length: Math.floor(span / 5) }, (_, i) => (i + 1) * 5)]);
  if (span >= 25) {
    // Keep long tables short: 1, 5, 10, then every 10 years.
    [...picks].forEach(y => { if (y > 10 && y % 10 !== 0) picks.delete(y); });
  }
  picks.add(span);
  return [...picks].filter(y => y >= 1 && y <= span).sort((a, b) => a - b);
}

/** The latest balances from the history, or null with none saved. */
export function latestBalances(history = []) {
  return history.length ? history[history.length - 1] : null;
}

/** The change in one figure since the snapshot before the latest, or null. */
export function changeSincePrevious(history = [], key) {
  if (history.length < 2) return null;
  const last = history[history.length - 1][key];
  const before = history[history.length - 2][key];
  if (last === null || last === undefined || before === null || before === undefined) return null;
  return last - before;
}

/** Money put in, opening balances of accounts added since, and growth (the rest) across the
 *  whole history (first to latest snapshot). */
export function historyTotals(history = []) {
  if (history.length < 2) return null;
  const change = history[history.length - 1].total - history[0].total;
  const contributed = history.slice(1).reduce((s, p) => s + (p.contributed ?? 0), 0);
  const added = history.slice(1).reduce((s, p) => s + (p.added ?? 0), 0);
  return { change, contributed, added, growth: change - contributed - added, from: history[0].date };
}

/** "30 Sept 2026" from "2026-09-30". */
export function dayLabel(isoDate, options = { day: 'numeric', month: 'short', year: 'numeric' }) {
  if (!isoDate) return '';
  const [y, m, d] = String(isoDate).split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString('en-GB', options);
}

/** Today's date as YYYY-MM-DD in local time. */
export function todayIso(today = new Date()) {
  const pad = (n) => String(n).padStart(2, '0');
  return `${today.getFullYear()}-${pad(today.getMonth() + 1)}-${pad(today.getDate())}`;
}

export const KIND_LABELS = { investments: 'Investments', savings: 'Cash savings' };

/** Latest balances totalled by type and overall (accounts with no balance count as £0). */
export function accountTotals(accounts = []) {
  const sum = (kind) => accounts
    .filter(a => (kind === 'savings') === (a.kind === 'savings'))
    .reduce((s, a) => s + (a.balance ?? 0), 0);
  const investments = sum('investments');
  const savings = sum('savings');
  return { investments, savings, total: investments + savings };
}

// Fixed order (checked for colour-blind separation, as on the Pay page). Each account's
// colour follows the order it was added in, so renaming or re-sorting never repaints it.
export const SERIES_COLOURS = ['#2b6cb0', '#00a888', '#dd6b20', '#6a4ce2', '#d28e05', '#e24d8b', '#319795', '#718096'];

/** Colour for each account id, by the order accounts were added. */
export function accountColours(accounts = []) {
  return Object.fromEntries(
    [...accounts].sort((a, b) => a.id - b.id).map((a, i) => [a.id, SERIES_COLOURS[i % SERIES_COLOURS.length]]),
  );
}

/** The total of the given accounts in a { accountId: balance } map. */
export function sumAccounts(byAccount = {}, accountIds = []) {
  return accountIds.reduce((s, id) => s + (byAccount[id] ?? 0), 0);
}

/** Each group's latest total (from its accounts' latest balances), its accounts, and the
 *  change since the date before the latest in the history. */
export function groupSummaries(groups = [], accounts = [], history = []) {
  const byId = Object.fromEntries(accounts.map(a => [a.id, a]));
  const last = history[history.length - 1];
  const before = history[history.length - 2];
  return groups.map(g => {
    const members = g.account_ids.map(id => byId[id]).filter(Boolean);
    const total = members.reduce((s, a) => s + (a.balance ?? 0), 0);
    const change = last && before
      ? sumAccounts(last.by_account, g.account_ids) - sumAccounts(before.by_account, g.account_ids)
      : null;
    return { ...g, members, total, change, changeSince: before?.date ?? null };
  });
}

export const SPLIT_VIEWS = [
  { key: 'type', label: 'Type' },
  { key: 'account', label: 'Account' },
  { key: 'group', label: 'Group' },
];

/**
 * The series to chart and tabulate for a "Show by" choice, and each history point with a
 * value per series:
 * - type: investments and cash savings (stacked; they add up to the total)
 * - account: one per account that has any balance (stacked)
 * - group: one per group (drawn as lines: groups can share accounts, so they needn't add up)
 * For accounts and groups, each point after the first also has `<key>__in` (money put in to
 * those accounts since the date before, from linked transactions), `<key>__added` (what
 * accounts added since then already held) and `<key>__growth` (the rest).
 */
export function splitSeries(view, history = [], accounts = [], groups = []) {
  let series;
  if (view === 'account') {
    const colours = accountColours(accounts);
    const used = new Set(history.flatMap(p => Object.keys(p.by_account ?? {}).map(Number)));
    series = accounts.filter(a => used.has(a.id)).map(a => ({
      key: `a${a.id}`, label: a.name, colour: colours[a.id], accountIds: [a.id],
    }));
  } else if (view === 'group') {
    series = groups.map((g, i) => ({
      key: `g${g.id}`, label: g.name, colour: SERIES_COLOURS[i % SERIES_COLOURS.length], accountIds: g.account_ids,
    }));
  } else {
    series = [
      { key: 'investments', label: 'Investments', colour: SERIES_COLOURS[0] },
      { key: 'savings', label: 'Cash savings', colour: SERIES_COLOURS[1] },
    ];
  }
  // For accounts and groups, each change after the first date is split into the money put
  // in to those accounts (from linked transactions) and growth: `<key>__in`, `<key>__growth`.
  const data = [];
  history.forEach((p, i) => {
    const row = { ...p };
    series.forEach(s => {
      if (!s.accountIds) return;
      row[s.key] = sumAccounts(p.by_account, s.accountIds);
      if (i > 0) {
        const putIn = sumAccounts(p.contributed_by_account ?? {}, s.accountIds);
        const added = sumAccounts(p.added_by_account ?? {}, s.accountIds);
        row[`${s.key}__in`] = putIn;
        row[`${s.key}__added`] = added;
        row[`${s.key}__growth`] = Math.round((row[s.key] - data[i - 1][s.key] - putIn - added) * 100) / 100;
      }
    });
    data.push(row);
  });
  return { series, data, stacked: view !== 'group' };
}

export const DW_PERIODS = [
  { key: '6', label: 'Last 6 months', months: 6 },
  { key: '12', label: 'Last 12 months', months: 12 },
  { key: 'all', label: 'All time', months: null },
];

/** Date range for a Deposits & withdrawals period, ending with `endMonth` (YYYY-MM, the
 *  latest month with transactions). `{}` (no limits) for all time or with no end month. */
export function periodRange(months, endMonth) {
  if (!months || !endMonth) return {};
  const [y, m] = endMonth.split('-').map(Number);
  const start = new Date(y, m - months, 1);
  const last = new Date(y, m, 0).getDate();
  const pad = (n) => String(n).padStart(2, '0');
  return {
    start_date: `${start.getFullYear()}-${pad(start.getMonth() + 1)}-01`,
    end_date: `${endMonth}-${pad(last)}`,
  };
}

/** Deposits (money out), withdrawals (money in) and net, for a list of transactions. */
export function depositTotals(transactions = []) {
  const deposits = transactions.filter(t => !t.is_income).reduce((s, t) => s + t.amount, 0);
  const withdrawals = transactions.filter(t => t.is_income).reduce((s, t) => s + t.amount, 0);
  return { deposits, withdrawals, net: deposits - withdrawals };
}

/**
 * Sections for "Your accounts" listed by group: one per group (name order), with its
 * accounts, total and change, then "Not in a group" for the rest. An account in several
 * groups is listed under each, with the names of its other groups in `alsoIn`.
 */
export function accountSections(groups = [], accounts = [], history = []) {
  const groupsOf = {};
  groups.forEach(g => g.account_ids.forEach(id => { (groupsOf[id] ??= []).push(g.name); }));
  const sections = groupSummaries(groups, accounts, history).map(g => ({
    key: `group-${g.id}`,
    group: groups.find(x => x.id === g.id),
    name: g.name,
    total: g.total,
    change: g.change,
    changeSince: g.changeSince,
    accounts: g.members.map(a => ({ ...a, alsoIn: (groupsOf[a.id] ?? []).filter(n => n !== g.name) })),
  }));
  const loose = accounts.filter(a => !groupsOf[a.id]);
  if (loose.length) {
    sections.push({
      key: 'ungrouped',
      group: null,
      name: 'Not in a group',
      total: loose.reduce((s, a) => s + (a.balance ?? 0), 0),
      change: null,
      changeSince: null,
      accounts: loose.map(a => ({ ...a, alsoIn: [] })),
    });
  }
  return sections;
}

/**
 * Sections for "Your accounts" listed by type: investments, then cash savings (each only
 * if you have such an account), with their accounts, total and change since the date
 * before the latest.
 */
export function typeSections(accounts = [], history = []) {
  const last = history[history.length - 1];
  const before = history[history.length - 2];
  return Object.keys(KIND_LABELS)
    .map(kind => {
      const members = accounts.filter(a => a.kind === kind);
      const ids = members.map(a => a.id);
      return {
        key: `type-${kind}`,
        group: null,
        kind,
        name: KIND_LABELS[kind],
        total: members.reduce((s, a) => s + (a.balance ?? 0), 0),
        change: last && before ? sumAccounts(last.by_account, ids) - sumAccounts(before.by_account, ids) : null,
        changeSince: before?.date ?? null,
        accounts: members.map(a => ({ ...a, alsoIn: [] })),
      };
    })
    .filter(sec => sec.accounts.length > 0);
}

/** The fewest characters a word linking transactions to an account can have. */
export const MIN_TERM = 3;

/** Add a word to the list: tidied, and refused if blank, too short or already there. */
export function addTerm(terms, raw) {
  const term = raw.split(/\s+/).filter(Boolean).join(' ');
  if (!term) return { terms };
  if (term.length < MIN_TERM) return { terms, problem: `Use at least ${MIN_TERM} characters, so it doesn’t match everything.` };
  if (terms.some(t => t.toLowerCase() === term.toLowerCase())) return { terms, problem: `“${term}” is already there.` };
  return { terms: [...terms, term] };
}

/** Does a deposit or withdrawal match a "Linked to" choice: 'all', 'none' (not linked to
 *  any account), 'g:<group id>' (linked to an account in that group) or an account id? */
export function matchesLink(t, link, groups = []) {
  if (link === 'all') return true;
  if (link === 'none') return t.linked_account_id == null;
  if (link.startsWith('g:')) {
    const group = groups.find(g => `g:${g.id}` === link);
    return Boolean(group) && group.account_ids.includes(t.linked_account_id);
  }
  return String(t.linked_account_id) === link;
}

/** Deposits, withdrawals, net and count for each group, from the transactions linked to its
 *  accounts. Groups can share accounts, so these needn't add up to the overall totals. */
export function groupDepositTotals(groups = [], transactions = []) {
  return groups.map(g => {
    const mine = transactions.filter(t => g.account_ids.includes(t.linked_account_id));
    return { id: g.id, name: g.name, count: mine.length, ...depositTotals(mine) };
  });
}

/** Deposits, withdrawals, net and count for each account that has transactions linked to it
 *  (or words set to link them), then "Not linked" when some aren't. These add up to the
 *  overall totals. */
export function accountDepositTotals(accounts = [], transactions = []) {
  const rows = accounts
    .filter(a => a.match_terms?.length || transactions.some(t => t.linked_account_id === a.id))
    .map(a => {
      const mine = transactions.filter(t => t.linked_account_id === a.id);
      return { id: String(a.id), name: a.name, count: mine.length, ...depositTotals(mine) };
    });
  const loose = transactions.filter(t => t.linked_account_id == null);
  if (loose.length) rows.push({ id: 'none', name: 'Not linked', count: loose.length, ...depositTotals(loose) });
  return rows;
}

/** Balances older than this many days count as out of date. */
export const STALE_DAYS = 31;

/** Whole days from one ISO date to a later one. */
export function daysBetween(fromIso, toIso) {
  return Math.round((Date.parse(`${toIso}T00:00:00Z`) - Date.parse(`${fromIso}T00:00:00Z`)) / 86400000);
}

/** "5 days", "11 weeks", "4 months": how long ago, roughly. */
export function ageLabel(days) {
  const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;
  if (days < 14) return plural(days, 'day');
  if (days < 7 * 13) return plural(Math.floor(days / 7), 'week');
  return plural(Math.floor(days / 30.4), 'month');
}

/** How much an account has grown since its first balance, not counting the money put in
 *  (from its linked transactions): { growth, pct, since, putIn }, or null with fewer than
 *  two balances. `pct` is growth as a share of the first balance plus the money put in. */
export function accountGrowth(history = [], accountId) {
  const id = String(accountId);
  const points = history.filter(p => p.by_account?.[id] !== undefined && p.by_account?.[id] !== null);
  const firstAt = points.findIndex(p => p.entered?.[id] !== undefined);
  if (firstAt === -1) return null;
  const first = points[firstAt];
  const last = points[points.length - 1];
  if (last.date === first.date) return null;
  const start = first.by_account[id];
  const putIn = history
    .filter(p => p.date > first.date && p.date <= last.date)
    .reduce((sum, p) => sum + (p.contributed_by_account?.[id] ?? 0), 0);
  const growth = last.by_account[id] - start - putIn;
  const base = start + putIn;
  return { growth, pct: base > 0 ? growth / base : null, since: first.date, putIn };
}

/** Months from one YYYY-MM to another, both included. */
export function monthsBetween(fromMonth, toMonth) {
  const [y1, m1] = fromMonth.split('-').map(Number);
  const [y2, m2] = toMonth.split('-').map(Number);
  return (y2 - y1) * 12 + (m2 - m1) + 1;
}

/** The average net amount put in to investing and to saving each month over the period the
 *  transactions were loaded for (`range`, as periodRange gives it; `{}` for all time, which
 *  runs from the first transaction to `endMonth`). Net: deposits less withdrawals, with a
 *  transfer between your own accounts already counted once. Null with nothing to go on. */
export function periodAverages(transactions = [], range = {}, endMonth = null) {
  let start;
  let end;
  if (range.start_date) {
    start = range.start_date.slice(0, 7);
    end = range.end_date.slice(0, 7);
  } else {
    const first = transactions.reduce((min, t) => (min === null || t.date < min ? t.date : min), null);
    if (!first || !endMonth) return null;
    start = first.slice(0, 7);
    end = endMonth;
  }
  const months = Math.max(1, monthsBetween(start, end));
  const net = kind => transactions
    .filter(t => t.kind === kind)
    .reduce((sum, t) => sum + (t.is_income ? -t.amount : t.amount), 0);
  const perMonth = kind => Math.round((net(kind) / months) * 100) / 100;
  return {
    monthly_investing: perMonth('investing'), monthly_saving: perMonth('saving'),
    months, start_month: start, end_month: end, all_time: !range.start_date,
  };
}

/** "over the last 12 months" or, for all time, "since Mar 2024". */
export function averagePeriodText(c) {
  if (c?.all_time && c.start_month) return `since ${dayLabel(`${c.start_month}-01`, { month: 'short', year: 'numeric' })}`;
  return `over the last ${c?.months ?? 12} months`;
}
