import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import PurchaseSearchLinks from './PurchaseSearchLinks';

const EXPENSE = { id: 5, date: '03/08/2026', description: 'CARD PAYMENT TO NETFLIX.COM 0308', amount: 1800 };

describe('PurchaseSearchLinks', () => {
  it('links to the calendar and a Gmail receipt search', () => {
    render(<PurchaseSearchLinks expense={EXPENSE} />);
    expect(screen.getByRole('link', { name: /Google Calendar/ })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Search Gmail for a receipt/ }).href).toContain('mail.google.com/mail/#search/');
  });

  it('searches the web for the full description and Gmail for the amount', () => {
    render(<PurchaseSearchLinks expense={EXPENSE} />);
    const web = new URL(screen.getByRole('link', { name: /Search the web/ }).href);
    expect(web.searchParams.get('q')).toBe(EXPENSE.description);
    const gmail = screen.getByRole('link', { name: /Search Gmail for £1,800.00/ });
    expect(decodeURIComponent(gmail.href)).toContain('("1,800.00" OR "1800.00")');
  });

  it('leaves out searches with nothing to search for', () => {
    render(<PurchaseSearchLinks expense={{ ...EXPENSE, description: ' ', amount: 0 }} />);
    expect(screen.queryByRole('link', { name: /Search the web/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /Search Gmail for £/ })).not.toBeInTheDocument();
  });
});
