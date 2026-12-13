import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent, within } from '@testing-library/react';
import CategoryPicker from './CategoryPicker';

const CATEGORIES = [
  { id: 1, name: 'Food', icon: '🍔', subcategories: [{ id: 11, name: 'Groceries' }] },
  { id: 2, name: 'Going Out', icon: '🎉', subcategories: [
    { id: 21, name: 'Restaurants' }, { id: 22, name: 'Pub' }, { id: 23, name: 'Cinema' },
  ] },
  { id: 3, name: 'Transport', icon: '🚗', subcategories: [] },
];

const optionNames = () => screen.getAllByRole('option').map(o => o.getAttribute('aria-label'));

describe('CategoryPicker (single)', () => {
  it('shows the selected label when closed', () => {
    render(<CategoryPicker categories={CATEGORIES} value="22" onChange={vi.fn()} />);
    expect(screen.getByRole('combobox', { name: 'Category' })).toHaveValue('🎉 Pub');
  });

  it('shows related sibling subcategories when searching for one', () => {
    render(<CategoryPicker categories={CATEGORIES} value="" onChange={vi.fn()} />);
    const input = screen.getByRole('combobox', { name: 'Category' });
    fireEvent.focus(input);
    fireEvent.change(input, { target: { value: 'pub' } });

    expect(optionNames()).toEqual([
      '🎉 Going Out (All)', '🎉 Pub', '🎉 Restaurants', '🎉 Cinema',
    ]);
    expect(screen.getByText('More in Going Out')).toBeInTheDocument();
    expect(screen.queryByRole('option', { name: /Food/ })).not.toBeInTheDocument();
  });

  it('lets you pick a related sibling', () => {
    const onChange = vi.fn();
    render(<CategoryPicker categories={CATEGORIES} value="" onChange={onChange} />);
    const input = screen.getByRole('combobox', { name: 'Category' });
    fireEvent.focus(input);
    fireEvent.change(input, { target: { value: 'pub' } });
    fireEvent.mouseDown(screen.getByRole('option', { name: /Cinema/ }));
    expect(onChange).toHaveBeenCalledWith('23');
  });

  it('navigates with the arrow keys, starting at the first match', () => {
    const onChange = vi.fn();
    render(<CategoryPicker categories={CATEGORIES} value="" onChange={onChange} />);
    const input = screen.getByRole('combobox', { name: 'Category' });
    fireEvent.focus(input);
    fireEvent.change(input, { target: { value: 'pub' } });
    fireEvent.keyDown(input, { key: 'ArrowDown' }); // Pub
    fireEvent.keyDown(input, { key: 'ArrowDown' }); // Restaurants
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(onChange).toHaveBeenCalledWith('21');
  });

  it('selects the only direct match on Enter even with related options shown', () => {
    const onChange = vi.fn();
    render(<CategoryPicker categories={CATEGORIES} value="" onChange={onChange} />);
    const input = screen.getByRole('combobox', { name: 'Category' });
    fireEvent.focus(input);
    fireEvent.change(input, { target: { value: 'pub' } });
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(onChange).toHaveBeenCalledWith('22');
  });

  it('closes on Escape', () => {
    render(<CategoryPicker categories={CATEGORIES} value="" onChange={vi.fn()} />);
    const input = screen.getByRole('combobox', { name: 'Category' });
    fireEvent.focus(input);
    expect(screen.getByRole('listbox')).toBeInTheDocument();
    fireEvent.keyDown(input, { key: 'Escape' });
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
  });

  it('shows an empty state', () => {
    render(<CategoryPicker categories={CATEGORIES} value="" onChange={vi.fn()} />);
    const input = screen.getByRole('combobox', { name: 'Category' });
    fireEvent.focus(input);
    fireEvent.change(input, { target: { value: 'zzz' } });
    expect(screen.getByText(/No categories match/)).toBeInTheDocument();
  });

  it('can hide Uncategorized and show a placeholder', () => {
    render(
      <CategoryPicker categories={CATEGORIES} value="" onChange={vi.fn()}
        uncategorizedValue={null} placeholder="-- Choose Target --" parentTag="General" />,
    );
    const input = screen.getByRole('combobox', { name: 'Category' });
    expect(input).toHaveValue('-- Choose Target --');
    fireEvent.focus(input);
    expect(screen.queryByRole('option', { name: /Uncategorized/ })).not.toBeInTheDocument();
    expect(screen.getByRole('option', { name: '🍔 Food (General)' })).toBeInTheDocument();
  });
});

describe('CategoryPicker (multiple)', () => {
  const props = {
    categories: CATEGORIES, multiple: true, valueType: 'name',
    includeDirect: true, uncategorizedValue: 'Uncategorized', placeholder: 'All Categories',
  };

  it('toggles values and keeps the menu open', () => {
    const onChange = vi.fn();
    const { rerender } = render(<CategoryPicker {...props} value="" onChange={onChange} />);
    const input = screen.getByRole('combobox', { name: 'Category' });
    fireEvent.focus(input);
    fireEvent.mouseDown(screen.getByRole('option', { name: /Pub/ }));
    expect(onChange).toHaveBeenLastCalledWith('Pub');

    rerender(<CategoryPicker {...props} value="Pub" onChange={onChange} />);
    expect(screen.getByRole('listbox')).toBeInTheDocument();
    expect(screen.getByRole('option', { name: /Pub/ })).toHaveAttribute('aria-selected', 'true');
    fireEvent.mouseDown(screen.getByRole('option', { name: /Cinema/ }));
    expect(onChange).toHaveBeenLastCalledWith('Pub,Cinema');
  });

  it('shows selected values as parent-qualified chips that can be removed', () => {
    const onChange = vi.fn();
    render(<CategoryPicker {...props} value="Pub,Food::direct" onChange={onChange} />);
    expect(screen.getByText('Going Out › Pub')).toBeInTheDocument();
    expect(screen.getByText('🍔 Food (Direct)')).toBeInTheDocument();
    fireEvent.mouseDown(screen.getByRole('button', { name: 'Remove Pub' }));
    expect(onChange).toHaveBeenCalledWith('Food::direct');
  });

  it('removes the last chip on Backspace in an empty input', () => {
    const onChange = vi.fn();
    render(<CategoryPicker {...props} value="Pub,Cinema" onChange={onChange} />);
    fireEvent.keyDown(screen.getByRole('combobox', { name: 'Category' }), { key: 'Backspace' });
    expect(onChange).toHaveBeenCalledWith('Pub');
  });

  it('groups options under their parent category', () => {
    render(<CategoryPicker {...props} value="" onChange={vi.fn()} />);
    fireEvent.focus(screen.getByRole('combobox', { name: 'Category' }));
    const group = screen.getByRole('group', { name: 'Going Out' });
    expect(within(group).getAllByRole('option').map(o => o.getAttribute('aria-label'))).toEqual([
      '🎉 Going Out (All)', '🎉 Going Out (Direct)', '🎉 Restaurants', '🎉 Pub', '🎉 Cinema',
    ]);
  });
});

describe('CategoryPicker (in place, e.g. a table chip)', () => {
  it('opens on mount with autoFocus and reports a dismiss without a pick', () => {
    const onChange = vi.fn();
    const onDismiss = vi.fn();
    render(<CategoryPicker categories={CATEGORIES} value="" onChange={onChange} onDismiss={onDismiss} autoFocus />);
    expect(screen.getByRole('listbox')).toBeInTheDocument();
    fireEvent.keyDown(screen.getByRole('combobox'), { key: 'Escape' });
    expect(onDismiss).toHaveBeenCalledTimes(1);
    expect(onChange).not.toHaveBeenCalled();
  });

  it('reports a click outside as a dismiss', () => {
    const onDismiss = vi.fn();
    render(<><CategoryPicker categories={CATEGORIES} value="" onChange={vi.fn()} onDismiss={onDismiss} autoFocus /><p>elsewhere</p></>);
    fireEvent.mouseDown(screen.getByText('elsewhere'));
    expect(onDismiss).toHaveBeenCalledTimes(1);
  });
});
