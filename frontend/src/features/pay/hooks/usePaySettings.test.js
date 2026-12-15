import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, act, waitFor } from '@testing-library/react';
import usePaySettings from './usePaySettings';
import { incomeApi, payApi } from '../../../api/client';

vi.mock('../../../api/client', () => ({
  incomeApi: { get: vi.fn(), updateSettings: vi.fn() },
  payApi: { list: vi.fn(), setFrom: vi.fn(), remove: vi.fn() },
}));

const planning = { id: 1, annual_return_pct: 7, birth_date: '1990-01-01', retirement_age: 67, updated_at: null };
const periods = [
  { month: '2025-01', monthly_net_income: 2800, monthly_gross_income: 3900, monthly_hours: 150 },
  { month: '2026-06', monthly_net_income: 3000, monthly_gross_income: 4500, monthly_hours: 150 },
];
const today = new Date(2026, 8, 15); // September 2026

describe('usePaySettings', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(console, 'error').mockImplementation(() => {});
    incomeApi.get.mockResolvedValue(planning);
    payApi.list.mockResolvedValue(periods);
  });

  it('combines today’s pay with the planning settings', async () => {
    const { result } = renderHook(() => usePaySettings(today));
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.settings).toEqual({
      monthly_net_income: 3000, monthly_gross_income: 4500, monthly_hours: 150,
      annual_return_pct: 7, birth_date: '1990-01-01', retirement_age: 67, pay_category_ids: null,
    });
    expect(result.current.pay.month).toBe('2026-06');
    expect(result.current.currentMonth).toBe('2026-09');
  });

  it('saves pay as a change from this month on', async () => {
    payApi.setFrom.mockResolvedValue({ ...periods[1], month: '2026-09', monthly_hours: 160 });
    const { result } = renderHook(() => usePaySettings(today));
    await waitFor(() => expect(result.current.loading).toBe(false));
    await act(() => result.current.savePay({ monthly_hours: 160 }));
    expect(payApi.setFrom).toHaveBeenCalledWith('2026-09', { monthly_hours: 160 });
    expect(result.current.settings.monthly_hours).toBe(160);
    expect(result.current.payPeriods.map(p => p.month)).toEqual(['2025-01', '2026-06', '2026-09']);
  });

  it('saves a pay change for another month', async () => {
    payApi.setFrom.mockResolvedValue({ month: '2025-09', monthly_net_income: 2900 });
    const { result } = renderHook(() => usePaySettings(today));
    await waitFor(() => expect(result.current.loading).toBe(false));
    await act(() => result.current.savePay({ monthly_net_income: 2900 }, '2025-09'));
    expect(payApi.setFrom).toHaveBeenCalledWith('2025-09', { monthly_net_income: 2900 });
    expect(result.current.payPeriods.map(p => p.month)).toEqual(['2025-01', '2025-09', '2026-06']);
    expect(result.current.settings.monthly_net_income).toBe(3000); // still today's pay
  });

  it('removes a pay change and falls back to the one before', async () => {
    payApi.remove.mockResolvedValue();
    const { result } = renderHook(() => usePaySettings(today));
    await waitFor(() => expect(result.current.loading).toBe(false));
    await act(() => result.current.removePay('2026-06'));
    expect(result.current.settings.monthly_net_income).toBe(2800);
  });

  it('saves planning settings', async () => {
    incomeApi.updateSettings.mockResolvedValue({ ...planning, retirement_age: 60 });
    const { result } = renderHook(() => usePaySettings(today));
    await waitFor(() => expect(result.current.loading).toBe(false));
    await act(() => result.current.saveSettings({ retirement_age: 60 }));
    expect(incomeApi.updateSettings).toHaveBeenCalledWith({ retirement_age: 60 });
    expect(result.current.settings.retirement_age).toBe(60);
  });

  it('reloads the saved values and shows an error when a save fails', async () => {
    incomeApi.updateSettings.mockRejectedValue(new Error('nope'));
    const { result } = renderHook(() => usePaySettings(today));
    await waitFor(() => expect(result.current.loading).toBe(false));
    await act(() => result.current.saveSettings({ retirement_age: 60 }));
    expect(result.current.error).toMatch(/Couldn’t save/);
    await waitFor(() => expect(result.current.settings.retirement_age).toBe(67));
  });
});
