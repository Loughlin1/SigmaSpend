import { describe, it, expect } from 'vitest';
import {
  buildCategoryGroups, searchCategoryGroups, flattenGroups, matchScore, highlightParts,
} from './categorySearch';

const CATEGORIES = [
  { id: 1, name: 'Food', icon: '🍔', subcategories: [{ id: 11, name: 'Groceries' }, { id: 12, name: 'Takeaway' }] },
  { id: 2, name: 'Going Out', icon: '🎉', subcategories: [
    { id: 21, name: 'Restaurants' }, { id: 22, name: 'Pub', icon: '🍺' }, { id: 23, name: 'Cinema' },
  ] },
  { id: 3, name: 'Transport', icon: '🚗', subcategories: [] },
  { id: 4, name: 'Public Transport', icon: '🚌', subcategories: [] },
];

const names = (groups) => groups.map(g => g.name);

describe('buildCategoryGroups', () => {
  it('uses ids as values by default and includes Uncategorized', () => {
    const groups = buildCategoryGroups(CATEGORIES);
    expect(groups[0].parents[0]).toMatchObject({ value: '', kind: 'special' });
    const food = groups.find(g => g.name === 'Food');
    expect(food.parents.map(o => o.value)).toEqual(['1']);
    expect(food.subs.map(o => o.value)).toEqual(['11', '12']);
    expect(food.parents[0].label).toBe('🍔 Food (All)');
  });

  it('supports name values, Direct options and no Uncategorized', () => {
    const groups = buildCategoryGroups(CATEGORIES, { valueType: 'name', includeDirect: true, uncategorizedValue: null });
    expect(groups[0].name).toBe('Food');
    expect(groups[0].parents.map(o => o.value)).toEqual(['Food', 'Food::direct']);
    // No Direct option for a category without subcategories
    expect(groups.find(g => g.name === 'Transport').parents).toHaveLength(1);
  });

  it('gives subcategories a parent-qualified chip label and inherits the parent icon', () => {
    const groups = buildCategoryGroups(CATEGORIES);
    const goingOut = groups.find(g => g.name === 'Going Out');
    expect(goingOut.subs[0]).toMatchObject({ icon: '🎉', chipLabel: 'Going Out › Restaurants' });
    expect(goingOut.subs[1].icon).toBe('🍺');
  });
});

describe('matchScore', () => {
  it('ranks exact, prefix, word-prefix, then substring matches', () => {
    expect(matchScore('Pub', 'pub')).toBe(0);
    expect(matchScore('Public Transport', 'pub')).toBe(1);
    expect(matchScore('Local Pub', 'pub')).toBe(2);
    expect(matchScore('Republic', 'pub')).toBe(3);
    expect(matchScore('Food', 'pub')).toBeNull();
  });

  it('ignores case and accents', () => {
    expect(matchScore('Café', 'cafe')).toBe(0);
  });
});

describe('searchCategoryGroups', () => {
  const groups = buildCategoryGroups(CATEGORIES);

  it('returns everything unmatched for an empty query', () => {
    const result = searchCategoryGroups(groups, '  ');
    expect(result).toHaveLength(groups.length);
    expect(flattenGroups(result).every(o => !o.matched)).toBe(true);
  });

  it('shows the parent and sibling subcategories when a subcategory matches', () => {
    const result = searchCategoryGroups(groups, 'pub');
    const goingOut = result.find(g => g.name === 'Going Out');
    expect(goingOut.parents[0].matched).toBe(false);
    // Match first, then siblings in their original order
    expect(goingOut.subs.map(s => [s.name, s.matched])).toEqual([
      ['Pub', true], ['Restaurants', false], ['Cinema', false],
    ]);
    expect(names(result)).not.toContain('Food');
  });

  it('orders groups by best match', () => {
    // "Pub" is an exact subcategory match, "Public Transport" only a prefix match
    expect(names(searchCategoryGroups(groups, 'pub'))).toEqual(['Going Out', 'Public Transport']);
  });

  it('keeps every subcategory when the parent name matches', () => {
    const [food] = searchCategoryGroups(groups, 'food');
    expect(food.parents[0].matched).toBe(true);
    expect(food.subs.map(s => s.name)).toEqual(['Groceries', 'Takeaway']);
  });

  it('matches Uncategorized', () => {
    expect(names(searchCategoryGroups(groups, 'uncat'))).toEqual(['Uncategorized']);
  });

  it('returns nothing when nothing matches', () => {
    expect(searchCategoryGroups(groups, 'zzz')).toEqual([]);
  });
});

describe('highlightParts', () => {
  it('splits around the first match', () => {
    expect(highlightParts('Local Pub', 'pub')).toEqual([
      { text: 'Local ', match: false },
      { text: 'Pub', match: true },
    ]);
  });

  it('returns the whole text when there is no query or match', () => {
    expect(highlightParts('Food', '')).toEqual([{ text: 'Food', match: false }]);
    expect(highlightParts('Food', 'x')).toEqual([{ text: 'Food', match: false }]);
  });
});
