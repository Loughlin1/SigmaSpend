import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import PurchaseSearchLinks from './PurchaseSearchLinks';

const EXPENSE = { id: 5, date: '03/08/2026', description: 'CARD PAYMENT TO NETFLIX.COM 0308', amount: 1800 };

describe('PurchaseSearchLinks', () => {
  let writeText;

  beforeEach(() => {
    writeText = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal('navigator', { ...navigator, clipboard: { writeText } });
  });
  afterEach(() => vi.unstubAllGlobals());

  it.each([
    ['iCloud Mail', 'https://www.icloud.com/mail/'],
    ['WhatsApp', 'https://web.whatsapp.com/'],
  ])('opens %s in a new tab and copies the shop name', async (app, url) => {
    render(<PurchaseSearchLinks expense={EXPENSE} />);
    const link = screen.getByRole('link', { name: new RegExp(`Search ${app}`) });
    expect(link).toHaveAttribute('href', url);
    expect(link).toHaveAttribute('target', '_blank');

    fireEvent.click(link);
    expect(writeText).toHaveBeenCalledWith('netflix.com');
    expect(await screen.findByText(new RegExp(`Copied “netflix.com”. Paste it into ${app}’s search box and look around .*Aug`))).toBeInTheDocument();
  });

  it('says what to type when copying fails', async () => {
    writeText.mockRejectedValue(new Error('denied'));
    render(<PurchaseSearchLinks expense={EXPENSE} />);
    fireEvent.click(screen.getByRole('link', { name: /Search WhatsApp/ }));
    expect(await screen.findByText(/Couldn’t copy. Type “netflix.com” into WhatsApp/)).toBeInTheDocument();
  });

  it('uses the whole description when no shop name can be picked out', () => {
    render(<PurchaseSearchLinks expense={{ ...EXPENSE, description: '12345 29/09' }} />);
    fireEvent.click(screen.getByRole('link', { name: /Search iCloud Mail/ }));
    expect(writeText).toHaveBeenCalledWith('12345 29/09');
  });

  it('copies nothing when there is no description', () => {
    render(<PurchaseSearchLinks expense={{ ...EXPENSE, description: '' }} />);
    fireEvent.click(screen.getByRole('link', { name: /Search WhatsApp/ }));
    expect(writeText).not.toHaveBeenCalled();
  });

  it('keeps the calendar and Gmail links', () => {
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
