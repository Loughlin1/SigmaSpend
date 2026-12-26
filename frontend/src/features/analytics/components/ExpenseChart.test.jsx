import { describe, it, expect } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import ExpenseChart from './ExpenseChart';

const row = (name, out, inn = 0, bucket = null) => ({
  period: '2026-09', type: 'category', category_name: name, parent_name: null, bucket,
  total_expenses: out, total_income: inn, net: inn - out,
});
const ROWS = [row('Food', 100), row('Salary', 0, 2000), { ...row('ISA', 300, 0, '20_savings'), total_saved: 300 }];

describe('ExpenseChart', () => {
  it('keeps savings out of net and expenses, and shows them under Saved', () => {
    render(<ExpenseChart expenses={ROWS} />);
    const metric = screen.getByLabelText('Metric:');
    expect(screen.getByText('Food')).toBeInTheDocument();
    expect(screen.queryByText('ISA')).not.toBeInTheDocument();

    fireEvent.change(metric, { target: { value: 'expenses' } });
    expect(screen.queryByText('ISA')).not.toBeInTheDocument();

    fireEvent.change(metric, { target: { value: 'saved' } });
    expect(screen.getByText('ISA')).toBeInTheDocument();
    expect(screen.getByText('£300.00')).toBeInTheDocument();
    expect(screen.queryByText('Food')).not.toBeInTheDocument();
  });
});
