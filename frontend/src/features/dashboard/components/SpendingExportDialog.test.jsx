import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { StrictMode } from 'react';
import SpendingExportDialog from './SpendingExportDialog';
import { expenseApi } from '../../../api/client';
import { downloadCsv } from '../../../utils/csv';

vi.mock('../../../api/client', () => ({ expenseApi: { getSummary: vi.fn() } }));
vi.mock('../../../utils/csv', async (original) => ({ ...(await original()), downloadCsv: vi.fn() }));

const ROWS = [
  { period: '2026-09', type: 'category', category_name: 'Food', parent_name: null, total_income: 0, total_expenses: 120.5, total_saved: 0 },
];

function open() {
  const onClose = vi.fn();
  render(<StrictMode><SpendingExportDialog month="2026-09" currentKey="2026-12" onClose={onClose} /></StrictMode>);
  return onClose;
}

describe('SpendingExportDialog', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    expenseApi.getSummary.mockResolvedValue(ROWS);
    window.print = vi.fn();
    document.title = 'Overview · SigmaSpend';
  });

  it('prints one report for the month being viewed, then tidies up', async () => {
    const onClose = open();
    fireEvent.click(screen.getByRole('button', { name: 'Create PDF' }));
    await waitFor(() => expect(window.print).toHaveBeenCalledTimes(1));
    expect(expenseApi.getSummary).toHaveBeenCalledWith({ group_by: 'month', start_date: '2026-09-01', end_date: '2026-09-30' });
    const report = document.querySelector('.print-report');
    expect(report).toHaveTextContent('Spending summary');
    expect(report).toHaveTextContent('Food£120.50100.0%');
    expect(document.title).toBe('sigmaspend-summary-september-2026');
    window.dispatchEvent(new Event('afterprint'));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('downloads a CSV for chosen dates', async () => {
    const onClose = open();
    fireEvent.change(screen.getByLabelText('Period'), { target: { value: 'custom' } });
    fireEvent.change(screen.getByLabelText('From'), { target: { value: '2026-04-06' } });
    fireEvent.click(screen.getByLabelText(/CSV/));
    fireEvent.click(screen.getByRole('button', { name: 'Download CSV' }));
    await waitFor(() => expect(onClose).toHaveBeenCalled());
    expect(expenseApi.getSummary).toHaveBeenCalledWith({ group_by: 'month', start_date: '2026-04-06', end_date: '2026-09-30' });
    expect(downloadCsv.mock.calls[0][0]).toBe('sigmaspend-summary-6-april-2026-to-30-september-2026');
    expect(downloadCsv.mock.calls[0][2]).toContainEqual(['Spending', 'Food', null, 120.5, 120.5]);
    expect(window.print).not.toHaveBeenCalled();
  });

  it('won’t export dates in the wrong order', () => {
    open();
    fireEvent.change(screen.getByLabelText('Period'), { target: { value: 'custom' } });
    fireEvent.change(screen.getByLabelText('To'), { target: { value: '2026-08-01' } });
    fireEvent.click(screen.getByRole('button', { name: 'Create PDF' }));
    expect(screen.getByText('The end date is before the start date')).toBeInTheDocument();
    expect(expenseApi.getSummary).not.toHaveBeenCalled();
  });

  it('says when there is nothing to export or the figures can’t load', async () => {
    open();
    expenseApi.getSummary.mockResolvedValueOnce([]);
    fireEvent.click(screen.getByRole('button', { name: 'Create PDF' }));
    expect(await screen.findByText('There are no transactions in this period.')).toBeInTheDocument();
    expenseApi.getSummary.mockRejectedValueOnce(new Error('down'));
    fireEvent.click(screen.getByRole('button', { name: 'Create PDF' }));
    expect(await screen.findByText(/Couldn’t load the figures/)).toBeInTheDocument();
    expect(window.print).not.toHaveBeenCalled();
  });
});
