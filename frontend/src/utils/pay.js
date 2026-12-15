// src/utils/pay.js
// Pay history helpers. Each pay period applies from its month (YYYY-MM) until the
// next one starts, so a pay change never rewrites older months.

/** The pay period in effect in `monthKey` (YYYY-MM), or null if it's before the first one. */
export function payForMonth(periods = [], monthKey) {
  let found = null;
  for (const p of periods) {
    if (p.month <= monthKey && (!found || p.month > found.month)) found = p;
  }
  return found;
}
