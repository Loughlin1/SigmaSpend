// The figures behind a trip's exported cost report.

const round2 = (n) => Math.round(n * 100) / 100;

/** "Travel > Hotels" → ["Travel", "Hotels"]. */
function categoryParts(path) {
  if (!path || path === 'Uncategorized') return ['Uncategorised', null];
  const [parent, sub = null] = path.split(' > ');
  return [parent, sub];
}

/**
 * What each transaction cost the trip, from the trip's transactions: [{ key, date, description,
 * category, subcategory, amount }]. Money back is negative, and only the parts of a split that
 * are for this trip count, so the amounts add up to the trip's total.
 */
export function tripTransactions(expenses, holidayId) {
  return expenses.flatMap(e => {
    const parts = e.splits?.length
      ? e.splits.filter(s => s.holiday_id === holidayId).map(s => ({ key: `${e.id}-${s.id}`, amount: s.amount, path: s.category_path }))
      : [{ key: String(e.id), amount: e.amount, path: e.category_metadata?.full_path }];
    return parts.map(({ key, amount, path }) => {
      const [category, subcategory] = categoryParts(path);
      return { key, date: e.date, description: e.description, category, subcategory, amount: round2(e.is_income ? -amount : amount) };
    });
  });
}

/** Every transaction linked to the trip, oldest first. `getAll` is the paged transactions call. */
export async function loadTripExpenses(getAll, holidayId) {
  const limit = 500;
  const all = [];
  for (;;) {
    const { items, total_count: count } = await getAll({ holiday_id: holidayId, sort_date: 'asc', skip: all.length, limit });
    all.push(...items);
    if (!items.length || all.length >= count) return all;
  }
}

/**
 * The breakdown's categories with their share, plus what's needed to reach the trip's total:
 * a category that got back more than it cost isn't in the breakdown, but lowers the total.
 */
export function tripCategories(breakdown, total) {
  const spent = round2(breakdown.reduce((s, i) => s + i.value, 0));
  return {
    items: breakdown.map(i => ({
      key: i.key, category: i.parentName ?? i.name, subcategory: i.parentName ? i.name : null, amount: i.value, share: spent > 0 ? i.value / spent : 0,
    })),
    paidBack: round2(total - spent),
  };
}
