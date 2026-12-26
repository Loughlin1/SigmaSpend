import { describe, it, expect } from 'vitest';
import {
  monthlyRate, project, milestoneYears, latestBalances, changeSincePrevious, historyTotals, dayLabel, todayIso,
  accountTotals, accountColours, groupSummaries, splitSeries, SERIES_COLOURS, periodRange, depositTotals, accountSections, typeSections, addTerm, periodAverages, averagePeriodText, monthsBetween, accountGrowth, ageLabel, daysBetween, matchesLink, groupDepositTotals, accountDepositTotals,
} from './investmentMath';

describe('monthlyRate', () => {
  it('compounds to the yearly rate', () => {
    expect((1 + monthlyRate(7)) ** 12).toBeCloseTo(1.07, 10);
    expect(monthlyRate(0)).toBe(0);
    expect(monthlyRate('')).toBe(0);
  });
});

describe('project', () => {
  it('grows a lump sum at the yearly return', () => {
    const points = project({ investments: 10000, returnPct: 7, years: 2 });
    expect(points).toHaveLength(3);
    expect(points[0]).toMatchObject({ year: 0, total: 10000, putIn: 10000, growth: 0 });
    expect(points[1].investments).toBeCloseTo(10700, 6);
    expect(points[2].investments).toBeCloseTo(11449, 6);
  });

  it('adds monthly contributions, with no growth at 0%', () => {
    const [, year1] = project({ savings: 1000, monthlySaving: 500, interestPct: 0, years: 1 });
    expect(year1.savings).toBeCloseTo(7000, 6);
    expect(year1.putIn).toBe(7000);
    expect(year1.growth).toBeCloseTo(0, 6);
  });

  it('matches the future value of a monthly annuity', () => {
    const r = monthlyRate(7);
    const [, , , , , , , , , , year10] = project({ monthlyInvesting: 300, returnPct: 7, years: 10 });
    const expected = 300 * (((1 + r) ** 120 - 1) / r);
    expect(year10.investments).toBeCloseTo(expected, 6);
    expect(year10.putIn).toBe(36000);
    expect(year10.growth).toBeCloseTo(expected - 36000, 6);
  });

  it('grows investments and savings at their own rates', () => {
    const [, year1] = project({ investments: 1000, savings: 1000, returnPct: 10, interestPct: 2, years: 1 });
    expect(year1.investments).toBeCloseTo(1100, 6);
    expect(year1.savings).toBeCloseTo(1020, 6);
    expect(year1.total).toBeCloseTo(2120, 6);
  });

  it('treats missing numbers as zero', () => {
    expect(project({ investments: null, savings: undefined, monthlyInvesting: '', years: 1 })[1].total).toBe(0);
  });
});

describe('milestoneYears', () => {
  it('picks 1, every 5 years and the last year', () => {
    expect(milestoneYears(10)).toEqual([1, 5, 10]);
    expect(milestoneYears(12)).toEqual([1, 5, 10, 12]);
    expect(milestoneYears(3)).toEqual([1, 3]);
    expect(milestoneYears(1)).toEqual([1]);
  });
  it('keeps long projections short', () => {
    expect(milestoneYears(40)).toEqual([1, 5, 10, 20, 30, 40]);
  });
});

const history = [
  { date: '2026-06-30', investments: 20000, savings: 8000, total: 28000, contributed: null },
  { date: '2026-07-31', investments: 20600, savings: 8000, total: 28600, contributed: 300 },
  { date: '2026-08-31', investments: 21000, savings: 9100, total: 30100, contributed: 1300 },
];

describe('history helpers', () => {
  it('finds the latest balances and the change since the one before', () => {
    expect(latestBalances(history).date).toBe('2026-08-31');
    expect(latestBalances([])).toBeNull();
    expect(changeSincePrevious(history, 'savings')).toBe(1100);
    expect(changeSincePrevious(history.slice(0, 1), 'total')).toBeNull();
  });

  it('splits the whole change into money put in and growth', () => {
    expect(historyTotals(history)).toEqual({ change: 2100, contributed: 1600, added: 0, growth: 500, from: '2026-06-30' });
    const more = [...history, { date: '2026-09-30', total: 38200, contributed: 0, added: 8000 }];
    expect(historyTotals(more)).toMatchObject({ change: 10200, contributed: 1600, added: 8000, growth: 600 });
    expect(historyTotals([history[0]])).toBeNull();
  });

  it('formats dates', () => {
    expect(dayLabel('2026-09-30')).toBe('30 Sept 2026');
    expect(todayIso(new Date(2026, 0, 5))).toBe('2026-01-05');
  });
});

describe('accountTotals', () => {
  it('adds up the latest balances by type, counting accounts with none as £0', () => {
    expect(accountTotals([
      { kind: 'investments', balance: 12000 },
      { kind: 'investments', balance: 8000.5 },
      { kind: 'savings', balance: 9000 },
      { kind: 'savings', balance: null },
    ])).toEqual({ investments: 20000.5, savings: 9000, total: 29000.5 });
    expect(accountTotals([])).toEqual({ investments: 0, savings: 0, total: 0 });
  });
});

describe('groups and splits', () => {
  const accounts = [
    { id: 3, name: 'Cash', kind: 'savings', balance: 900 },
    { id: 1, name: 'ISA', kind: 'investments', balance: 1200 },
    { id: 2, name: 'Pension', kind: 'investments', balance: 800 },
  ];
  const groups = [{ id: 7, name: 'Retirement', account_ids: [1, 2] }, { id: 8, name: 'Empty', account_ids: [] }];
  const hist = [
    { date: '2026-08-31', investments: 1800, savings: 900, total: 2700, by_account: { 1: 1000, 2: 800, 3: 900 } },
    { date: '2026-09-30', investments: 2000, savings: 900, total: 2900, by_account: { 1: 1200, 2: 800, 3: 900 } },
  ];

  it('colours accounts by the order they were added', () => {
    expect(accountColours(accounts)).toEqual({ 1: SERIES_COLOURS[0], 2: SERIES_COLOURS[1], 3: SERIES_COLOURS[2] });
  });

  it('totals each group and its change since the date before', () => {
    const [retirement, empty] = groupSummaries(groups, accounts, hist);
    expect(retirement).toMatchObject({ total: 2000, change: 200, changeSince: '2026-08-31' });
    expect(retirement.members.map(a => a.name)).toEqual(['ISA', 'Pension']);
    expect(empty).toMatchObject({ total: 0, change: 0 });
    expect(groupSummaries(groups, accounts, hist.slice(1))[0].change).toBeNull();
  });

  it('splits the history by type, account or group', () => {
    expect(splitSeries('type', hist).series.map(s => s.key)).toEqual(['investments', 'savings']);
    const byAccount = splitSeries('account', hist, accounts);
    expect(byAccount.series.map(s => s.label)).toEqual(['Cash', 'ISA', 'Pension']);
    expect(byAccount.data[1]).toMatchObject({ a1: 1200, a2: 800, a3: 900 });
    expect(byAccount.stacked).toBe(true);
    const byGroup = splitSeries('group', hist, accounts, groups);
    expect(byGroup.data.map(d => d.g7)).toEqual([1800, 2000]);
    expect(byGroup.stacked).toBe(false);
  });

  it('leaves out accounts that never had a balance', () => {
    expect(splitSeries('account', hist, [...accounts, { id: 9, name: 'New' }]).series).toHaveLength(3);
  });
});

describe('deposits and withdrawals', () => {
  it('works out the date range of a period ending with the latest month', () => {
    expect(periodRange(6, '2026-09')).toEqual({ start_date: '2026-04-01', end_date: '2026-09-30' });
    expect(periodRange(12, '2026-02')).toEqual({ start_date: '2025-03-01', end_date: '2026-02-28' });
    expect(periodRange(null, '2026-09')).toEqual({});
    expect(periodRange(6, null)).toEqual({});
  });

  it('totals deposits, withdrawals and net', () => {
    expect(depositTotals([
      { amount: 300, is_income: false }, { amount: 500, is_income: false }, { amount: 200, is_income: true },
    ])).toEqual({ deposits: 800, withdrawals: 200, net: 600 });
  });
});

describe('accountSections', () => {
  const accounts = [
    { id: 1, name: 'ISA', balance: 100 }, { id: 2, name: 'Pension', balance: 50 }, { id: 3, name: 'Savings', balance: 20 },
    { id: 4, name: 'Old', balance: 5 },
  ];
  const groups = [{ id: 7, name: 'Quick', account_ids: [1, 3] }, { id: 8, name: 'Retirement', account_ids: [2, 1] }];

  it('lists accounts under each group, then the rest', () => {
    const s = accountSections(groups, accounts, []);
    expect(s.map(x => [x.name, x.total, x.accounts.map(a => a.name)])).toEqual([
      ['Quick', 120, ['ISA', 'Savings']],
      ['Retirement', 150, ['Pension', 'ISA']],
      ['Not in a group', 5, ['Old']],
    ]);
    expect(s[0].accounts[0].alsoIn).toEqual(['Retirement']);
    expect(s[1].accounts[0].alsoIn).toEqual([]);
  });

  it('has no "Not in a group" section when every account is grouped', () => {
    expect(accountSections(groups, accounts.slice(0, 3), []).map(x => x.name)).toEqual(['Quick', 'Retirement']);
  });
});

describe('typeSections', () => {
  it('splits accounts into investments then cash savings, with totals and change', () => {
    const accounts = [
      { id: 1, name: 'ISA', kind: 'investments', balance: 100 },
      { id: 2, name: 'Savings', kind: 'savings', balance: 20 },
      { id: 3, name: 'Pension', kind: 'investments', balance: 50 },
    ];
    const history = [
      { date: '2026-08-31', by_account: { 1: 90, 2: 15, 3: 50 } },
      { date: '2026-09-30', by_account: { 1: 100, 2: 20, 3: 50 } },
    ];
    expect(typeSections(accounts, history).map(s => [s.name, s.total, s.change, s.changeSince, s.accounts.map(a => a.name)])).toEqual([
      ['Investments', 150, 10, '2026-08-31', ['ISA', 'Pension']],
      ['Cash savings', 20, 5, '2026-08-31', ['Savings']],
    ]);
  });

  it('leaves out a type you have no accounts of', () => {
    expect(typeSections([{ id: 2, name: 'Savings', kind: 'savings', balance: 20 }], []).map(s => [s.name, s.change]))
      .toEqual([['Cash savings', null]]);
  });
});

describe('addTerm', () => {
  it('tidies a word and adds it, refusing blanks, short words and repeats', () => {
    expect(addTerm(['VANGUARD'], '  vg   isa ')).toEqual({ terms: ['VANGUARD', 'vg isa'] });
    expect(addTerm(['VANGUARD'], '   ')).toEqual({ terms: ['VANGUARD'] });
    expect(addTerm([], 'ab').problem).toMatch(/at least 3 characters/);
    expect(addTerm(['VANGUARD'], 'vanguard').problem).toBe('“vanguard” is already there.');
  });
});

describe('splitSeries put in and growth', () => {
  it('splits each account’s change into what was put in and the rest', () => {
    const history = [
      { date: '2026-08-31', by_account: { 1: 1000, 2: 500 }, contributed_by_account: {} },
      { date: '2026-09-30', by_account: { 1: 1350, 2: 500 }, contributed_by_account: { 1: 300 } },
    ];
    const accounts = [{ id: 1, name: 'ISA' }, { id: 2, name: 'Pension' }];
    const { data } = splitSeries('account', history, accounts, []);
    expect(data[0].a1__in).toBeUndefined();
    expect([data[1].a1__in, data[1].a1__growth, data[1].a2__in, data[1].a2__growth]).toEqual([300, 50, 0, 0]);
    const groups = splitSeries('group', history, accounts, [{ id: 9, name: 'Both', account_ids: [1, 2] }]).data;
    expect([groups[1].g9__in, groups[1].g9__growth]).toEqual([300, 50]);
  });
});

describe('deposit and withdrawal totals by account and group', () => {
  const tx = [
    { linked_account_id: 1, amount: 300, is_income: false },
    { linked_account_id: 1, amount: 50, is_income: true },
    { linked_account_id: 3, amount: 500, is_income: false },
    { linked_account_id: null, amount: 20, is_income: false },
  ];
  const groups = [{ id: 7, name: 'Retirement', account_ids: [1, 2] }, { id: 8, name: 'Quick', account_ids: [1, 3] }];

  it('matches a transaction to a Linked to choice', () => {
    expect(['all', 'none', 'g:7', 'g:8', '3', 'g:99'].map(link => matchesLink(tx[2], link, groups)))
      .toEqual([true, false, false, true, true, false]);
    expect(matchesLink(tx[3], 'none', groups)).toBe(true);
  });

  it('totals each group from its accounts', () => {
    expect(groupDepositTotals(groups, tx)).toEqual([
      { id: 7, name: 'Retirement', count: 2, deposits: 300, withdrawals: 50, net: 250 },
      { id: 8, name: 'Quick', count: 3, deposits: 800, withdrawals: 50, net: 750 },
    ]);
  });

  it('totals each account, then those not linked', () => {
    const accounts = [
      { id: 1, name: 'ISA', match_terms: ['VG'] }, { id: 2, name: 'Pension', match_terms: [] },
      { id: 3, name: 'Savings', match_terms: ['SAV'] },
    ];
    expect(accountDepositTotals(accounts, tx).map(r => [r.id, r.name, r.count, r.net])).toEqual([
      ['1', 'ISA', 2, 250], ['3', 'Savings', 1, 500], ['none', 'Not linked', 1, 20],
    ]);
  });
});

describe('how out of date balances are', () => {
  it('counts days between dates', () => {
    expect(daysBetween('2026-09-30', '2026-12-17')).toBe(78);
    expect(daysBetween('2026-03-28', '2026-03-30')).toBe(2); // across the clocks changing
  });

  it('says roughly how long ago', () => {
    expect([1, 5, 13, 14, 78, 90, 91, 200].map(ageLabel)).toEqual([
      '1 day', '5 days', '13 days', '2 weeks', '11 weeks', '12 weeks', '2 months', '6 months',
    ]);
  });
});

describe('an account’s growth since its first balance', () => {
  const history = [
    { date: '2026-01-31', entered: { 2: 500 }, by_account: { 2: 500 } },
    { date: '2026-02-28', entered: { 1: 1000 }, by_account: { 1: 1000, 2: 500 } },
    { date: '2026-03-31', entered: { 1: 1350 }, by_account: { 1: 1350, 2: 500 }, contributed_by_account: { 1: 300 } },
    { date: '2026-04-30', entered: { 2: 480 }, by_account: { 1: 1350, 2: 480 }, contributed_by_account: { 1: 100 } },
  ];

  it('takes off the money put in, and is a share of what started plus what went in', () => {
    // 1,000 then 300 and 100 put in, ending at 1,350 (carried to April): it shrank by 50.
    expect(accountGrowth(history, 1)).toEqual({ growth: -50, pct: -50 / 1400, since: '2026-02-28', putIn: 400 });
    expect(accountGrowth(history, 2)).toEqual({ growth: -20, pct: -0.04, since: '2026-01-31', putIn: 0 });
  });

  it('needs two balances', () => {
    expect(accountGrowth(history.slice(0, 2), 1)).toBeNull();
    expect(accountGrowth(history, 9)).toBeNull();
  });
});

describe('the average put in a month over a period', () => {
  const tx = [
    { date: '2026-09-10', amount: 600, is_income: false, kind: 'investing' },
    { date: '2026-08-10', amount: 500, is_income: false, kind: 'saving' },
    { date: '2026-08-20', amount: 200, is_income: true, kind: 'saving' }, // taken back out
    { date: '2026-03-05', amount: 300, is_income: false, kind: 'saving' },
  ];

  it('counts months, both ends included', () => {
    expect(monthsBetween('2025-10', '2026-09')).toBe(12);
    expect(monthsBetween('2026-09', '2026-09')).toBe(1);
  });

  it('nets off withdrawals over the period loaded', () => {
    const c = periodAverages(tx, { start_date: '2025-10-01', end_date: '2026-09-30' }, '2026-09');
    expect(c).toEqual({
      monthly_investing: 50, monthly_saving: 50, months: 12, start_month: '2025-10', end_month: '2026-09', all_time: false,
    });
    expect(averagePeriodText(c)).toBe('over the last 12 months');
  });

  it('for all time, runs from the first transaction', () => {
    const c = periodAverages(tx, {}, '2026-09');
    expect([c.months, c.monthly_investing, c.monthly_saving, c.all_time]).toEqual([7, 85.71, 85.71, true]);
    expect(averagePeriodText(c)).toBe('since Mar 2026');
    expect(periodAverages([], {}, '2026-09')).toBeNull();
  });
});

describe('taking money out', () => {
  it('stops a projection at £0', () => {
    const [, y1, y2] = project({ savings: 1000, monthlySaving: -200, interestPct: 0, years: 2 });
    expect([y1.savings, y1.putIn, y1.growth]).toEqual([0, 0, 0]);
    expect(y2.total).toBe(0);
  });

  it('leaves what an added account already held out of its growth', () => {
    const { data } = splitSeries('account', [
      { date: '2026-08-31', by_account: { 1: 1000 }, contributed_by_account: {} },
      { date: '2026-09-30', by_account: { 1: 1000, 2: 8000 }, contributed_by_account: {}, added_by_account: { 2: 8000 } },
    ], [{ id: 1, name: 'ISA' }, { id: 2, name: 'Pension' }]);
    expect([data[1].a2__in, data[1].a2__added, data[1].a2__growth]).toEqual([0, 8000, 0]);
  });
});
