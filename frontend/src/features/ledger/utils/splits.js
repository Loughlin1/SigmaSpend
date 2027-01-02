// src/features/ledger/utils/splits.js
//
// The parts of a split transaction, as the edit form holds them, and what they add up to.
// A part is { key, amount: '80', category_id: '7', holiday_id: '', repays, categoryPath }.
// `repays` is the purchase a part pays back ({ id, description, date, amount }) or null; a
// linked part takes its category and holiday from that purchase.
// Sums are in whole pence so 0.1 + 0.2 adds up.
import { parseLedgerDate } from './ledgerFormat';

export const toPence = (value) => Math.round((Number(value) || 0) * 100);
const fromPence = (pence) => (pence / 100).toFixed(2).replace(/\.00$/, '');
const idText = (id) => (id != null ? String(id) : '');

let nextKey = 0;
export const newPart = (fields = {}) => ({
  key: `p${nextKey++}`, amount: '', category_id: '', holiday_id: '', repays: null, categoryPath: '', ...fields,
});

export const partsFromExpense = (expense) => (expense?.splits ?? []).map(s => newPart({
  amount: String(s.amount),
  category_id: idText(s.category_id),
  holiday_id: idText(s.holiday_id),
  repays: s.repays ?? null,
  categoryPath: s.category_path ?? '',
}));

export const partsPayload = (parts) => parts.map(p => ({
  amount: toPence(p.amount) / 100,
  category_id: p.category_id ? Number(p.category_id) : null,
  holiday_id: p.holiday_id ? Number(p.holiday_id) : null,
  repays_id: p.repays?.id ?? null,
}));

/** What is still to assign, in pence: negative when the parts come to too much. */
export const unassignedPence = (total, parts) => toPence(total) - parts.reduce((sum, p) => sum + toPence(p.amount), 0);

export const splitProblem = (total, parts, formatMoney) => {
  if (!parts.length) return '';
  if (parts.some(p => toPence(p.amount) <= 0)) return 'Give each part an amount above zero';
  const left = unassignedPence(total, parts);
  if (left > 0) return `${formatMoney(left / 100)} still to assign`;
  if (left < 0) return `${formatMoney(-left / 100)} too much: the parts come to more than the transaction`;
  return '';
};

/**
 * Tidies the form after its parts change. One part always has the whole amount, and one
 * that doesn't pay anything back is just an ordinary transaction with that category.
 */
export function withParts(form, parts) {
  if (parts.length !== 1) return { ...form, splits: parts };
  const [only] = parts;
  if (!only.repays) return { ...form, splits: [], category_id: only.category_id, holiday_id: only.holiday_id };
  return { ...form, splits: [{ ...only, amount: form.amount }] };
}

export const startSplit = (form) => ({
  ...form,
  splits: [newPart({ amount: form.amount, category_id: form.category_id, holiday_id: form.holiday_id }), newPart()],
});

/** Change a part's amount. With two parts, the other takes the rest. */
export function withPartAmount(form, key, amount) {
  const rest = toPence(form.amount) - toPence(amount);
  return {
    ...form,
    splits: form.splits.map(p => {
      if (p.key === key) return { ...p, amount };
      return form.splits.length === 2 && toPence(amount) > 0 && rest > 0 ? { ...p, amount: fromPence(rest) } : p;
    }),
  };
}

export const withNewPart = (form) => {
  const left = unassignedPence(form.amount, form.splits);
  return { ...form, splits: [...form.splits, newPart({ amount: left > 0 ? fromPence(left) : '' })] };
};

/** Change the transaction's amount: a single part follows it. */
export const withAmount = (form, amount) => withParts({ ...form, amount }, form.splits);

/** Change between spending and income: only income can pay something back. */
export function withType(form, isIncome) {
  const next = { ...form, is_income: isIncome };
  return isIncome || !form.splits.length ? next : withParts(next, form.splits.map(p => ({ ...p, repays: null })));
}

/**
 * Link a part to the purchase it pays back. `key` null links the whole transaction. The
 * part can't pay back more than is left on the purchase, so any extra stays as its own part.
 */
export function withPayback(form, key, choice) {
  const parts = key === null
    ? [newPart({ amount: form.amount, category_id: form.category_id, holiday_id: form.holiday_id })]
    : form.splits;
  const target = key ?? parts[0].key;
  const wanted = toPence(parts.find(p => p.key === target).amount);
  const paying = Math.min(wanted, choice.leftPence) || (parts.length > 1 ? choice.leftPence : 0);
  const linked = parts.flatMap(p => {
    if (p.key !== target) return [p];
    const link = {
      ...p, amount: paying ? fromPence(paying) : p.amount,
      repays: choice.purchase, category_id: choice.category_id, holiday_id: choice.holiday_id, categoryPath: choice.categoryPath,
    };
    const extra = wanted - paying;
    return paying && extra > 0
      ? [link, newPart({ amount: fromPence(extra), category_id: p.category_id, holiday_id: p.holiday_id })]
      : [link];
  });
  return withParts(form, linked);
}

/**
 * The purchases a payback could be for, from a page of transactions: one choice each, or
 * one per part when the purchase is itself split. Leaves out any already fully paid back,
 * counting what other parts of this form pay back.
 */
export function paybackChoices(purchases, { expenseId = null, parts = [], key = null } = {}) {
  return purchases.flatMap(e => {
    const elsewhere = (e.paid_back_by ?? []).filter(b => b.expense.id !== expenseId)
      .reduce((sum, b) => sum + toPence(b.amount), 0);
    const here = parts.filter(p => p.key !== key && p.repays?.id === e.id)
      .reduce((sum, p) => sum + toPence(p.amount), 0);
    const leftPence = toPence(e.amount) - elsewhere - here;
    if (leftPence <= 0) return [];
    const purchase = { id: e.id, description: e.description, date: e.date, amount: e.amount };
    if ((e.splits ?? []).length > 1) {
      return e.splits.map(s => ({
        id: `${e.id}-${s.id}`, purchase, leftPence: Math.min(leftPence, toPence(s.amount)), amount: s.amount,
        category_id: idText(s.category_id), holiday_id: idText(s.holiday_id), categoryPath: s.category_path,
      }));
    }
    return [{
      id: String(e.id), purchase, leftPence, amount: e.amount,
      category_id: idText(e.category_id), holiday_id: idText(e.holiday_id),
      categoryPath: e.category_metadata?.full_path ?? '',
    }];
  });
}

export const MATCH_LABELS = { same: 'Same amount', double: 'Twice the amount' };

/**
 * Whether a purchase looks like what a payback is for: 'same' when it cost exactly that, or
 * 'double' when it cost exactly twice that (a bill split in two). Otherwise null, as it is
 * when there is less left to pay back than the payback.
 */
export function amountMatch(purchasePence, paybackPence, leftPence = purchasePence) {
  if (paybackPence <= 0 || leftPence < paybackPence) return null;
  if (purchasePence === paybackPence) return 'same';
  return purchasePence === paybackPence * 2 ? 'double' : null;
}

/** Each payback choice with its `match`, for a payback of this many pence. */
export const withMatches = (choices, paybackPence) => choices.map(c => (
  { ...c, match: amountMatch(toPence(c.amount), paybackPence, c.leftPence) }
));

export const MATCH_DAYS = 90; // further apart than this, an equal amount is more likely chance

/**
 * Matching amounts within MATCH_DAYS first (the same, then twice), then everything else. The
 * nearest in date comes first within each.
 */
export function likeliestFirst(choices, date) {
  const day = parseLedgerDate(date);
  if (!day) return choices;
  const gap = (c) => Math.round(Math.abs(parseLedgerDate(c.purchase.date) - day) / 86400000);
  const rank = (c) => (gap(c) <= MATCH_DAYS ? { same: 0, double: 1 }[c.match] ?? 2 : 2);
  return [...choices].sort((a, b) => rank(a) - rank(b) || gap(a) - gap(b));
}

export const paidBackPence = (expense) => (expense?.paid_back_by ?? []).reduce((sum, b) => sum + toPence(b.amount), 0);

/** "Uncategorised" in the app's spelling, and › between a category and its subcategory. */
export const categoryLabel = (path) => (
  !path || path === 'Uncategorized' ? 'Uncategorised' : path.replace(' > ', ' › ')
);
