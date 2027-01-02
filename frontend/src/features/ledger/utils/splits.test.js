import { describe, it, expect } from 'vitest';
import {
  amountMatch, likeliestFirst, newPart, paybackChoices, partsPayload, splitProblem, startSplit, withAmount, withNewPart, withPartAmount,
  withParts, withPayback, withType,
} from './splits';
import { formatMoney } from './ledgerFormat';

const form = (over = {}) => ({ amount: '100', is_income: true, category_id: '7', holiday_id: '', splits: [], ...over });
const choice = (over = {}) => ({
  purchase: { id: 1, description: 'Dinner', date: '05/09/2026', amount: 120 },
  leftPence: 12000, category_id: '3', holiday_id: '', categoryPath: 'Eating Out', ...over,
});
const amounts = (f) => f.splits.map(p => p.amount);

describe('splitting', () => {
  it('starts with the transaction’s category, and gives the second part the rest', () => {
    const f = startSplit(form());
    expect(f.splits[0]).toMatchObject({ amount: '100', category_id: '7' });
    expect(amounts(withPartAmount(f, f.splits[0].key, '80'))).toEqual(['80', '20']);
    expect(amounts(withPartAmount(f, f.splits[0].key, '79.99'))).toEqual(['79.99', '20.01']);
  });

  it('leaves the others alone with three parts, and fills a new one with what is left', () => {
    let f = form({ splits: [newPart({ amount: '50' }), newPart({ amount: '20' })] });
    f = withNewPart(f);
    expect(amounts(f)).toEqual(['50', '20', '30']);
    expect(amounts(withPartAmount(f, f.splits[0].key, '40'))).toEqual(['40', '20', '30']);
  });

  it('says what is wrong with the amounts, in pence', () => {
    const problem = (...list) => splitProblem('0.30', list.map(amount => newPart({ amount })), formatMoney);
    expect(problem('0.1', '0.2')).toBe('');
    expect(problem('0.1', '0.1')).toBe('£0.10 still to assign');
    expect(problem('0.3', '0.1')).toMatch(/£0.10 too much/);
    expect(problem('0.3', '')).toMatch(/above zero/);
  });

  it('goes back to an ordinary transaction when one plain part is left', () => {
    expect(withParts(form(), [newPart({ amount: '20', category_id: '9' })])).toMatchObject({ splits: [], category_id: '9' });
  });
});

describe('paybacks', () => {
  it('links the whole transaction, and follows its amount', () => {
    const f = withPayback(form(), null, choice());
    expect(partsPayload(f.splits)).toEqual([{ amount: 100, category_id: 3, holiday_id: null, repays_id: 1 }]);
    expect(amounts(withAmount(f, '90'))).toEqual(['90']);
  });

  it('keeps what is over the purchase as its own part', () => {
    const f = withPayback(form(), null, choice({ leftPence: 8000 }));
    expect(partsPayload(f.splits)).toEqual([
      { amount: 80, category_id: 3, holiday_id: null, repays_id: 1 },
      { amount: 20, category_id: 7, holiday_id: null, repays_id: null },
    ]);
  });

  it('drops the link when the transaction becomes spending', () => {
    expect(withType(withPayback(form(), null, choice()), false)).toMatchObject({ is_income: false, splits: [], category_id: '3' });
  });

  it('offers only what is left on each purchase', () => {
    const purchases = [
      { id: 1, amount: 120, paid_back_by: [{ amount: 50, expense: { id: 8 } }, { amount: 30, expense: { id: 9 } }] },
      { id: 2, amount: 40, paid_back_by: [{ amount: 40, expense: { id: 8 } }] },
    ];
    // Editing transaction 9: its own £30 is free to be assigned again.
    expect(paybackChoices(purchases, { expenseId: 9 }).map(c => [c.purchase.id, c.leftPence])).toEqual([[1, 7000]]);
    const parts = [newPart({ amount: '20', repays: { id: 1 } })];
    expect(paybackChoices(purchases, { expenseId: 9, parts })[0].leftPence).toBe(5000);
  });

  it('offers each part of a split purchase', () => {
    const [a, b] = paybackChoices([{ id: 1, amount: 100, splits: [
      { id: 5, amount: 60, category_id: 3, category_path: 'Groceries' }, { id: 6, amount: 40, category_id: 4, category_path: 'Travel' },
    ] }]);
    expect([a.leftPence, a.category_id, b.leftPence, b.category_id]).toEqual([6000, '3', 4000, '4']);
  });
});

describe('amountMatch', () => {
  it('spots exactly the same amount and exactly twice it', () => {
    expect(amountMatch(3010, 3010)).toBe('same');
    expect(amountMatch(6020, 3010)).toBe('double');
    expect(amountMatch(6021, 3010)).toBeNull();
    expect(amountMatch(0, 0)).toBeNull();
  });

  it('needs enough left to pay back', () => {
    expect(amountMatch(6020, 3010, 3010)).toBe('double');
    expect(amountMatch(3010, 3010, 1000)).toBeNull();
  });

  it('sorts matches first, then the nearest date', () => {
    const c = (id, date, match = null) => ({ id, match, purchase: { date } });
    const sorted = likeliestFirst([
      c('far', '01/09/2026'), c('after', '03/10/2026'), c('double', '01/10/2026', 'double'), c('same', '01/08/2026', 'same'),
    ], '2026-10-02');
    expect(sorted.map(x => x.id)).toEqual(['same', 'double', 'after', 'far']);
  });

  it('ranks a match from long ago by its date alone', () => {
    const c = (id, date, match = null) => ({ id, match, purchase: { date } });
    const sorted = likeliestFirst([c('old', '01/10/2025', 'same'), c('near', '01/09/2026')], '2026-10-02');
    expect(sorted.map(x => x.id)).toEqual(['near', 'old']);
    expect(likeliestFirst(sorted, '')).toEqual(sorted);
  });
});
