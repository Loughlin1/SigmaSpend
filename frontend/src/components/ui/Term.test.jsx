import { describe, it, expect } from 'vitest';
import { act, render, screen, fireEvent } from '@testing-library/react';
import Term from './Term';

describe('Term', () => {
  const setup = () => {
    render(<Term meaning="What’s left after deductions.">Net</Term>);
    return screen.getByRole('button', { name: 'Net' });
  };

  it('shows its meaning on hover, including while the pointer is on the tooltip', () => {
    const term = setup();
    expect(screen.queryByRole('tooltip')).not.toBeInTheDocument();
    fireEvent.mouseEnter(term.parentElement);
    const tip = screen.getByRole('tooltip');
    expect(tip).toHaveTextContent('What’s left after deductions.');
    fireEvent.mouseOut(term, { relatedTarget: tip });
    expect(screen.getByRole('tooltip')).toBeInTheDocument();
    fireEvent.mouseOut(tip, { relatedTarget: document.body });
    expect(screen.queryByRole('tooltip')).not.toBeInTheDocument();
  });

  it('works from the keyboard, and Escape closes it', () => {
    const term = setup();
    act(() => term.focus());
    expect(term).toHaveAccessibleDescription('What’s left after deductions.');
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('tooltip')).not.toBeInTheDocument();
  });

  it('opens on a tap and closes on leaving', () => {
    const term = setup();
    fireEvent.click(term);
    expect(screen.getByRole('tooltip')).toBeInTheDocument();
    fireEvent.blur(term);
    expect(screen.queryByRole('tooltip')).not.toBeInTheDocument();
  });

  it('shows one at a time', () => {
    render(<><Term meaning="First.">One</Term><Term meaning="Second.">Two</Term></>);
    act(() => screen.getByRole('button', { name: 'One' }).focus());
    fireEvent.mouseEnter(screen.getByRole('button', { name: 'Two' }).parentElement);
    expect(screen.getByRole('tooltip')).toHaveTextContent('Second.');
  });
});
