// src/components/ui/CategoryPicker/categorySearch.js
//
// Pure helpers behind the category pickers: turn the category tree into
// grouped options, and search those groups so that a match on one subcategory
// also brings in its parent and sibling subcategories ("related" options).

const DEFAULT_ICON = '📁';

/**
 * Build option groups from the category tree.
 *
 * @param {Array} categories  [{ id, name, icon, subcategories: [{ id, name, icon }] }]
 * @param {Object} opts
 * @param {'id'|'name'} opts.valueType   use category ids or names as option values
 * @param {boolean} opts.includeDirect   add a "(Direct)" option for parents with subcategories
 *                                       (value `${name}::direct`, name mode only)
 * @param {string|null} opts.uncategorizedValue  value for the Uncategorized option; null to omit it
 * @param {string} opts.parentTag        tag on a parent option that has subcategories ("All", "General")
 * @returns {Array} groups: [{ key, name, icon, parents: [option], subs: [option] }]
 */
export function buildCategoryGroups(categories = [], {
  valueType = 'id',
  includeDirect = false,
  uncategorizedValue = '',
  parentTag = 'All',
} = {}) {
  const groups = [];

  if (uncategorizedValue !== null) {
    groups.push({
      key: '__uncategorized',
      name: 'Uncategorized',
      icon: '❓',
      parents: [{
        value: uncategorizedValue,
        name: 'Uncategorized',
        icon: '❓',
        kind: 'special',
        label: '❓ Uncategorized',
        chipLabel: '❓ Uncategorized',
      }],
      subs: [],
    });
  }

  for (const cat of categories) {
    const icon = cat.icon || DEFAULT_ICON;
    const subcats = cat.subcategories || [];
    const hasSubs = subcats.length > 0;
    const parentValue = valueType === 'id' ? String(cat.id) : cat.name;

    const parents = [{
      value: parentValue,
      name: cat.name,
      icon,
      kind: 'parent',
      tag: hasSubs ? parentTag : null,
      label: hasSubs ? `${icon} ${cat.name} (${parentTag})` : `${icon} ${cat.name}`,
      chipLabel: hasSubs ? `${icon} ${cat.name} (${parentTag})` : `${icon} ${cat.name}`,
    }];

    if (includeDirect && hasSubs && valueType === 'name') {
      parents.push({
        value: `${cat.name}::direct`,
        name: cat.name,
        icon,
        kind: 'direct',
        tag: 'Direct only',
        label: `${icon} ${cat.name} (Direct)`,
        chipLabel: `${icon} ${cat.name} (Direct)`,
      });
    }

    const subs = subcats.map(sub => {
      const subIcon = sub.icon || icon;
      return {
        value: valueType === 'id' ? String(sub.id) : sub.name,
        name: sub.name,
        icon: subIcon,
        kind: 'sub',
        parentName: cat.name,
        label: `${subIcon} ${sub.name}`,
        chipLabel: `${cat.name} › ${sub.name}`,
      };
    });

    groups.push({ key: `cat-${cat.id}`, name: cat.name, icon, parents, subs });
  }

  return groups;
}

export function normalize(text) {
  return String(text ?? '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .trim();
}

/**
 * How well `name` matches `query` (lower is better), or null for no match.
 * 0 exact, 1 prefix, 2 prefix of a later word, 3 anywhere.
 */
export function matchScore(name, query) {
  const n = normalize(name);
  const q = normalize(query);
  if (!q) return null;
  if (n === q) return 0;
  if (n.startsWith(q)) return 1;
  if (n.split(/[\s/&,()-]+/).some(word => word.startsWith(q))) return 2;
  if (n.includes(q)) return 3;
  return null;
}

/**
 * Filter groups by query.
 *
 * - A match on the parent name keeps the whole group.
 * - A match on a subcategory keeps the parent and every sibling subcategory,
 *   so related options show alongside the match.
 * - Groups are ordered by their best match; original order breaks ties.
 *
 * Every returned option carries `matched` (true when its own name matched).
 * With an empty query every group is returned and nothing is marked matched.
 */
export function searchCategoryGroups(groups, query) {
  const q = normalize(query);
  if (!q) {
    return groups.map(g => ({
      ...g,
      parents: g.parents.map(o => ({ ...o, matched: false })),
      subs: g.subs.map(o => ({ ...o, matched: false })),
    }));
  }

  const results = [];
  groups.forEach((group, index) => {
    const parentScore = matchScore(group.name, q);
    const subs = group.subs.map(o => ({ ...o, score: matchScore(o.name, q) }));
    const subScores = subs.map(s => s.score).filter(s => s !== null);

    if (parentScore === null && subScores.length === 0) return;

    const best = Math.min(...[parentScore, ...subScores].filter(s => s !== null));
    results.push({
      ...group,
      index,
      best,
      parents: group.parents.map(o => ({ ...o, matched: parentScore !== null })),
      // Matching subcategories first (best match first), then their siblings in original order.
      subs: subs
        .map((s, i) => ({ s, i }))
        .sort((a, b) => (a.s.score ?? 99) - (b.s.score ?? 99) || a.i - b.i)
        .map(({ s: { score, ...o } }) => ({ ...o, matched: score !== null })),
    });
  });

  results.sort((a, b) => a.best - b.best || a.index - b.index);
  return results.map(g => {
    const out = { ...g };
    delete out.index;
    delete out.best;
    return out;
  });
}

/** Flatten groups into the order options are shown in. */
export function flattenGroups(groups) {
  return groups.flatMap(g => [...g.parents, ...g.subs]);
}

/** Split `text` into [{ text, match }] parts around the first occurrence of `query`. */
export function highlightParts(text, query) {
  const q = normalize(query);
  if (!q) return [{ text, match: false }];
  const at = normalize(text).indexOf(q);
  // normalize() can change length for some characters; fall back to no highlight then.
  if (at < 0 || normalize(text).length !== String(text).toLowerCase().trim().length) {
    return [{ text, match: false }];
  }
  return [
    { text: text.slice(0, at), match: false },
    { text: text.slice(at, at + q.length), match: true },
    { text: text.slice(at + q.length), match: false },
  ].filter(p => p.text);
}
