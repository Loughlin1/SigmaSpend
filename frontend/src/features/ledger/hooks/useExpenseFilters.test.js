import { describe, it, expect } from 'vitest';
import { createElement } from 'react';
import { renderHook, act } from '@testing-library/react';
import { MemoryRouter, useLocation } from 'react-router';
import useExpenseFilters, { buildLedgerSearch } from './useExpenseFilters';

// Render the hook inside a router at `url`, exposing the current location's search too.
function renderFilters(url = '/transactions') {
  const wrapper = ({ children }) => createElement(MemoryRouter, { initialEntries: [url] }, children);
  return renderHook(() => ({ ...useExpenseFilters(), search: useLocation().search }), { wrapper });
}

describe('useExpenseFilters', () => {
  it('initialises with all default filter values and page 1', () => {
    const { result } = renderFilters();
    const f = result.current.filters;
    expect(f.category).toBe('');
    expect(f.account_id).toBe('');
    expect(f.is_income).toBe('');
    expect(f.holiday_id).toBe('');
    expect(f.start_date).toBe('');
    expect(f.end_date).toBe('');
    expect(f.q).toBe('');
    expect(f.min_amount).toBe('');
    expect(f.max_amount).toBe('');
    expect(f.sort_date).toBe('desc');
    expect(result.current.page).toBe(1);
  });

  it('reads filters and page from the URL', () => {
    const { result } = renderFilters('/transactions?holiday_id=3&is_income=false&sort_date=asc&page=4&q=coffee');
    expect(result.current.filters).toMatchObject({ holiday_id: '3', is_income: false, sort_date: 'asc', q: 'coffee' });
    expect(result.current.page).toBe(4);
  });

  it('ignores unknown keys and invalid values', () => {
    const { result } = renderFilters('/transactions?evil=1&sort_date=sideways&is_income=maybe&page=-2');
    expect(result.current.filters).not.toHaveProperty('evil');
    expect(result.current.filters.sort_date).toBe('desc');
    expect(result.current.filters.is_income).toBe('');
    expect(result.current.page).toBe(1);
  });

  it('writes a filter change to the URL', () => {
    const { result } = renderFilters();
    act(() => result.current.handleFilterChange('category', 'Food'));
    expect(result.current.filters.category).toBe('Food');
    expect(result.current.search).toBe('?category=Food');
  });

  it('converts is_income strings to booleans', () => {
    const { result } = renderFilters();
    act(() => result.current.handleFilterChange('is_income', 'true'));
    expect(result.current.filters.is_income).toBe(true);
    act(() => result.current.handleFilterChange('is_income', false));
    expect(result.current.filters.is_income).toBe(false);
    act(() => result.current.handleFilterChange('is_income', ''));
    expect(result.current.filters.is_income).toBe('');
    expect(result.current.search).toBe('');
  });

  it('leaves defaults out of the URL', () => {
    const { result } = renderFilters('/transactions?sort_date=asc');
    act(() => result.current.handleFilterChange('sort_date', 'desc'));
    expect(result.current.search).toBe('');
  });

  it('resets to page 1 when a filter changes', () => {
    const { result } = renderFilters('/transactions?page=5');
    act(() => result.current.handleFilterChange('start_date', '2024-01-01'));
    expect(result.current.page).toBe(1);
    expect(result.current.search).toBe('?start_date=2024-01-01');
  });

  it('keeps every update when several are made at once (e.g. a date preset)', () => {
    const { result } = renderFilters();
    act(() => {
      result.current.handleFilterChange('start_date', '2024-01-01');
      result.current.handleFilterChange('end_date', '2024-01-31');
    });
    expect(result.current.filters.start_date).toBe('2024-01-01');
    expect(result.current.filters.end_date).toBe('2024-01-31');
  });

  it('setPage writes the page, omitting page 1', () => {
    const { result } = renderFilters('/transactions?category=Food');
    act(() => result.current.setPage(3));
    expect(result.current.search).toBe('?category=Food&page=3');
    act(() => result.current.setPage(1));
    expect(result.current.search).toBe('?category=Food');
  });

  it('reads rows per page from the URL, ignoring sizes that are not offered', () => {
    expect(renderFilters().result.current.limit).toBe(25);
    expect(renderFilters('/transactions?per_page=100').result.current.limit).toBe(100);
    expect(renderFilters('/transactions?per_page=9999').result.current.limit).toBe(25);
  });

  it('setLimit writes rows per page, omitting the default, and goes back to page 1', () => {
    const { result } = renderFilters('/transactions?category=Food&page=3');
    act(() => result.current.setLimit(50));
    expect(result.current.search).toBe('?category=Food&per_page=50');
    act(() => result.current.setLimit(25));
    expect(result.current.search).toBe('?category=Food');
  });

  it('keeps rows per page when filters change or are cleared', () => {
    const { result } = renderFilters('/transactions?per_page=50');
    act(() => result.current.handleFilterChange('category', 'Food'));
    expect(result.current.limit).toBe(50);
    act(() => result.current.handleFilterChange('reset', null));
    expect(result.current.search).toBe('?per_page=50');
  });

  it('reset clears all filters and the page', () => {
    const { result } = renderFilters('/transactions?category=Food&start_date=2024-01-01&page=2');
    act(() => result.current.handleFilterChange('reset', null));
    expect(result.current.filters.category).toBe('');
    expect(result.current.filters.sort_date).toBe('desc');
    expect(result.current.search).toBe('');
  });

  it('preserves other filters when updating one field', () => {
    const { result } = renderFilters();
    act(() => {
      result.current.handleFilterChange('category', 'Transport');
      result.current.handleFilterChange('q', 'coffee');
    });
    expect(result.current.filters.category).toBe('Transport');
    expect(result.current.filters.q).toBe('coffee');
  });
});

describe('buildLedgerSearch', () => {
  it('builds a query string from filters, skipping empty, default and unknown values', () => {
    expect(buildLedgerSearch({
      category: 'Food,Groceries', is_income: false, start_date: '2026-01-01', end_date: '',
      sort_date: 'desc', bogus: 'x', holiday_id: 3,
    })).toBe('?category=Food%2CGroceries&is_income=false&start_date=2026-01-01&holiday_id=3');
  });

  it('returns an empty string when nothing is set', () => {
    expect(buildLedgerSearch({})).toBe('');
  });
});
