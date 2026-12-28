import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import LedgerFilters from './LedgerFilters';
import { getDatePresets, getWholeYear } from '../utils/ledgerFilters';
import { expenseApi } from '../../../api/client';

// filters.css import would fail in jsdom — stub it
vi.mock('../../../styles/filters.css', () => ({}));
vi.mock('../../../api/client', () => ({ expenseApi: { getYears: vi.fn() } }));

const HOLIDAYS = [
  { id: 1, name: 'Paris', destination: 'France', flag: '🇫🇷' },
];

const DEFAULT_FILTERS = {
  is_income: '',
  account_id: '',
  category: '',
  holiday_id: '',
  start_date: '',
  end_date: '',
  min_amount: '',
  max_amount: '',
  sort_date: 'desc',
  q: '',
};

describe('LedgerFilters', () => {
  let onFilterChange;

  beforeEach(() => {
    vi.clearAllMocks();
    onFilterChange = vi.fn();
    expenseApi.getYears.mockResolvedValue([]);
  });

  it('renders the search input', () => {
    render(<LedgerFilters filters={DEFAULT_FILTERS} onFilterChange={onFilterChange} accountNameMap={{}} categories={[]} />);
    expect(screen.getByPlaceholderText(/Search description/i)).toBeInTheDocument();
  });

  it('shows Filters toggle button', () => {
    render(<LedgerFilters filters={DEFAULT_FILTERS} onFilterChange={onFilterChange} accountNameMap={{}} categories={[]} />);
    expect(screen.getByRole('button', { name: /Filters/i })).toBeInTheDocument();
  });

  it('does not show filter drawer by default', () => {
    render(<LedgerFilters filters={DEFAULT_FILTERS} onFilterChange={onFilterChange} accountNameMap={{}} categories={[]} />);
    expect(screen.queryByLabelText(/Type/i)).not.toBeInTheDocument();
  });

  it('opens filter drawer when Filters button is clicked', () => {
    render(<LedgerFilters filters={DEFAULT_FILTERS} onFilterChange={onFilterChange} accountNameMap={{}} categories={[]} />);
    fireEvent.click(screen.getByRole('button', { name: /Filters/i }));
    expect(screen.getByLabelText(/Type/i)).toBeInTheDocument();
  });

  it('does not show active count badge when no active filters', () => {
    render(<LedgerFilters filters={DEFAULT_FILTERS} onFilterChange={onFilterChange} accountNameMap={{}} categories={[]} />);
    // The badge only appears when activeCount > 0
    expect(screen.queryByText('0')).not.toBeInTheDocument();
  });

  it('shows active count badge for each non-default filter', () => {
    const filtersWithActive = { ...DEFAULT_FILTERS, is_income: true, start_date: '2024-01-01' };
    render(<LedgerFilters filters={filtersWithActive} onFilterChange={onFilterChange} accountNameMap={{}} categories={[]} />);
    // 2 active filters
    expect(screen.getByText('2')).toBeInTheDocument();
  });

  it('shows Clear all button when there are active filters', () => {
    const filtersWithActive = { ...DEFAULT_FILTERS, start_date: '2024-01-01' };
    render(<LedgerFilters filters={filtersWithActive} onFilterChange={onFilterChange} accountNameMap={{}} categories={[]} />);
    expect(screen.getByRole('button', { name: 'Clear all' })).toBeInTheDocument();
  });

  it('calls onFilterChange with reset when Clear all is clicked', () => {
    const filtersWithActive = { ...DEFAULT_FILTERS, start_date: '2024-01-01' };
    render(<LedgerFilters filters={filtersWithActive} onFilterChange={onFilterChange} accountNameMap={{}} categories={[]} />);
    fireEvent.click(screen.getByRole('button', { name: 'Clear all' }));
    expect(onFilterChange).toHaveBeenCalledWith('reset', null);
  });

  it('does not count sort order as an active filter', () => {
    render(<LedgerFilters filters={{ ...DEFAULT_FILTERS, sort_date: 'asc' }} onFilterChange={onFilterChange} accountNameMap={{}} categories={[]} />);
    expect(screen.queryByRole('button', { name: 'Clear all' })).not.toBeInTheDocument();
  });

  it('shows a removable chip for each active filter while the drawer is closed', () => {
    const filters = { ...DEFAULT_FILTERS, account_id: '1', holiday_id: '1', category: 'Food,Uncategorized' };
    render(<LedgerFilters filters={filters} onFilterChange={onFilterChange} accountNameMap={{ 1: 'Barclays' }} categories={[]} holidays={HOLIDAYS} />);

    expect(screen.getByText('Account: Barclays')).toBeInTheDocument();
    expect(screen.getByText('Holiday: 🇫🇷 Paris')).toBeInTheDocument();
    expect(screen.getByText('Category: Food')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Remove filter Category: Food' }));
    expect(onFilterChange).toHaveBeenCalledWith('category', 'Uncategorized');

    fireEvent.click(screen.getByRole('button', { name: 'Remove filter Account: Barclays' }));
    expect(onFilterChange).toHaveBeenCalledWith('account_id', '');
  });

  it('shows one chip for a date range and clears both ends together', () => {
    const filters = { ...DEFAULT_FILTERS, start_date: '2024-01-01', end_date: '2024-01-31' };
    render(<LedgerFilters filters={filters} onFilterChange={onFilterChange} accountNameMap={{}} categories={[]} />);
    expect(screen.getByText(/Date: 1 Jan 2024 – 31 Jan 2024/)).toBeInTheDocument();
    expect(screen.getByText('1')).toBeInTheDocument(); // badge counts the range once

    fireEvent.click(screen.getByRole('button', { name: /Remove filter Date/ }));
    expect(onFilterChange).toHaveBeenCalledWith('start_date', '');
    expect(onFilterChange).toHaveBeenCalledWith('end_date', '');
  });

  it('applies a date preset from the drawer', () => {
    render(<LedgerFilters filters={DEFAULT_FILTERS} onFilterChange={onFilterChange} accountNameMap={{}} categories={[]} />);
    fireEvent.click(screen.getByRole('button', { name: /Filters/i }));
    fireEvent.click(screen.getByRole('button', { name: 'This month' }));

    const presets = getDatePresets();
    const thisMonth = presets.find(p => p.key === 'this_month');
    expect(onFilterChange).toHaveBeenCalledWith('start_date', thisMonth.start);
    expect(onFilterChange).toHaveBeenCalledWith('end_date', thisMonth.end);
  });

  it('computes calendar-correct preset ranges', () => {
    const presets = getDatePresets(new Date(2024, 2, 15)); // 15 Mar 2024 (leap year)
    const byKey = Object.fromEntries(presets.map(p => [p.key, p]));
    expect(byKey.this_month).toMatchObject({ start: '2024-03-01', end: '2024-03-31' });
    expect(byKey.last_month).toMatchObject({ start: '2024-02-01', end: '2024-02-29' });
    expect(byKey.last_3_months).toMatchObject({ start: '2024-01-01', end: '2024-03-31' });
    expect(byKey.last_year).toMatchObject({ start: '2023-01-01', end: '2023-12-31' });
  });

  it('selects a whole year from the years with transactions', async () => {
    expenseApi.getYears.mockResolvedValue([2023, 2022]);
    render(<LedgerFilters filters={DEFAULT_FILTERS} onFilterChange={onFilterChange} />);
    fireEvent.click(screen.getByRole('button', { name: /Filters/i }));

    const picker = await screen.findByRole('combobox', { name: 'Whole year' });
    expect([...picker.options].map(o => o.text)).toEqual(['Year…', '2023', '2022']);
    fireEvent.change(picker, { target: { value: '2022' } });
    expect(onFilterChange).toHaveBeenCalledWith('start_date', '2022-01-01');
    expect(onFilterChange).toHaveBeenCalledWith('end_date', '2022-12-31');
  });

  it('shows the chosen year in the chip and picker, and clears it with Any year', () => {
    const filters = { ...DEFAULT_FILTERS, start_date: '2020-01-01', end_date: '2020-12-31' };
    render(<LedgerFilters filters={filters} onFilterChange={onFilterChange} />);
    expect(screen.getByText('Date: 2020')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /^Filters/ }));

    const picker = screen.getByRole('combobox', { name: 'Whole year' });
    expect(picker).toHaveValue('2020');
    fireEvent.change(picker, { target: { value: '' } });
    expect(onFilterChange).toHaveBeenCalledWith('start_date', '');
    expect(onFilterChange).toHaveBeenCalledWith('end_date', '');
  });

  it('only treats 1 January to 31 December of one year as a whole year', () => {
    expect(getWholeYear('2023-01-01', '2023-12-31')).toBe('2023');
    expect(getWholeYear('2022-01-01', '2023-12-31')).toBe('');
    expect(getWholeYear('2023-01-01', '2023-11-30')).toBe('');
    expect(getWholeYear('2023-01-01', '')).toBe('');
    expect(getWholeYear('', '')).toBe('');
  });

  it('clears the search box with its clear button', () => {
    render(<LedgerFilters filters={{ ...DEFAULT_FILTERS, q: 'coffee' }} onFilterChange={onFilterChange} accountNameMap={{}} categories={[]} />);
    fireEvent.click(screen.getByRole('button', { name: 'Clear search' }));
    expect(onFilterChange).toHaveBeenCalledWith('q', '');
    expect(screen.getByPlaceholderText(/Search description/i)).toHaveValue('');
  });

  it('warns when the amount range cannot match anything', () => {
    render(<LedgerFilters filters={{ ...DEFAULT_FILTERS, min_amount: '50', max_amount: '10' }} onFilterChange={onFilterChange} accountNameMap={{}} categories={[]} />);
    fireEvent.click(screen.getByRole('button', { name: /Filters/i }));
    expect(screen.getByRole('alert')).toHaveTextContent(/Min amount is greater than max amount/);
  });

  it('debounces search input and calls onFilterChange with q', async () => {
    vi.useFakeTimers();
    render(<LedgerFilters filters={DEFAULT_FILTERS} onFilterChange={onFilterChange} accountNameMap={{}} categories={[]} />);

    fireEvent.change(screen.getByPlaceholderText(/Search description/i), { target: { value: 'coffee' } });

    vi.advanceTimersByTime(400);

    expect(onFilterChange).toHaveBeenCalledWith('q', 'coffee');
    vi.useRealTimers();
  });

  it('renders account options in the filter drawer', () => {
    const accountNameMap = { 1: 'Barclays', 2: 'Nationwide' };
    render(<LedgerFilters filters={DEFAULT_FILTERS} onFilterChange={onFilterChange} accountNameMap={accountNameMap} categories={[]} />);
    fireEvent.click(screen.getByRole('button', { name: /Filters/i }));
    expect(screen.getByRole('option', { name: 'Barclays' })).toBeInTheDocument();
  });

  it('renders holiday filter when holidays are provided', () => {
    render(<LedgerFilters filters={DEFAULT_FILTERS} onFilterChange={onFilterChange} accountNameMap={{}} categories={[]} holidays={HOLIDAYS} />);
    fireEvent.click(screen.getByRole('button', { name: /Filters/i }));
    expect(screen.getByLabelText(/Holiday/i)).toBeInTheDocument();
    expect(screen.getByRole('option', { name: /Paris/i })).toBeInTheDocument();
  });

  it('does not render holiday filter when no holidays provided', () => {
    render(<LedgerFilters filters={DEFAULT_FILTERS} onFilterChange={onFilterChange} accountNameMap={{}} categories={[]} holidays={[]} />);
    fireEvent.click(screen.getByRole('button', { name: /Filters/i }));
    expect(screen.queryByLabelText(/Holiday/i)).not.toBeInTheDocument();
  });

  it('calls onFilterChange when Type select changes', () => {
    render(<LedgerFilters filters={DEFAULT_FILTERS} onFilterChange={onFilterChange} accountNameMap={{}} categories={[]} />);
    fireEvent.click(screen.getByRole('button', { name: /Filters/i }));

    fireEvent.change(screen.getByLabelText(/Type/i), { target: { value: 'true' } });
    expect(onFilterChange).toHaveBeenCalledWith('is_income', true);
  });

});
