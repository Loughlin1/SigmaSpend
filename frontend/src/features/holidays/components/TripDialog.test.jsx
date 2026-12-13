import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import TripDialog from './TripDialog';

function renderDialog(props = {}) {
  const onSave = vi.fn().mockResolvedValue({});
  const onClose = vi.fn();
  render(<TripDialog onSave={onSave} onClose={onClose} {...props} />);
  return { onSave, onClose };
}

describe('TripDialog', () => {
  it('needs a name, and focuses it on open', () => {
    const { onSave } = renderDialog();
    expect(screen.getByLabelText('Trip name')).toHaveFocus();
    fireEvent.click(screen.getByRole('button', { name: 'Add trip' }));
    expect(screen.getByText('Give the trip a name')).toBeInTheDocument();
    expect(onSave).not.toHaveBeenCalled();
  });

  it('won’t save an end date before the start date', () => {
    const { onSave } = renderDialog();
    fireEvent.change(screen.getByLabelText('Trip name'), { target: { value: 'Paris' } });
    fireEvent.change(screen.getByLabelText('First day'), { target: { value: '2026-05-10' } });
    fireEvent.change(screen.getByLabelText('Last day'), { target: { value: '2026-05-08' } });
    expect(screen.getByText('The end date is before the start date')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Add trip' }));
    expect(onSave).not.toHaveBeenCalled();
  });

  it('suggests a flag from the destination, and saves the trip', async () => {
    const { onSave } = renderDialog();
    fireEvent.change(screen.getByLabelText('Trip name'), { target: { value: ' Barcelona Summer ' } });
    fireEvent.change(screen.getByLabelText('Destination'), { target: { value: 'Barcelona, Spain' } });
    fireEvent.click(screen.getByRole('button', { name: /Use the Spain flag/ }));
    expect(screen.getByRole('button', { name: 'Flag' })).toHaveTextContent('Spain');
    fireEvent.click(screen.getByRole('button', { name: 'Add trip' }));
    await waitFor(() => expect(onSave).toHaveBeenCalledWith({
      name: 'Barcelona Summer', destination: 'Barcelona, Spain', start_date: null, end_date: null, notes: null, flag: '🇪🇸',
    }));
  });

  it('finds a flag by country name', () => {
    renderDialog();
    fireEvent.click(screen.getByRole('button', { name: 'Flag' }));
    fireEvent.change(screen.getByLabelText('Search countries'), { target: { value: 'jap' } });
    fireEvent.click(screen.getByRole('option', { name: 'Japan' }));
    expect(screen.getByRole('button', { name: 'Flag' })).toHaveTextContent('Japan');
  });

  it('closes the flag list on Escape without closing the dialog', () => {
    const { onClose } = renderDialog();
    fireEvent.click(screen.getByRole('button', { name: 'Flag' }));
    fireEvent.keyDown(screen.getByLabelText('Search countries'), { key: 'Escape' });
    expect(screen.queryByLabelText('Search countries')).not.toBeInTheDocument();
    expect(onClose).not.toHaveBeenCalled();
    fireEvent.keyDown(document.body, { key: 'Escape' });
    expect(onClose).toHaveBeenCalled();
  });

  it('shows the error and stays open if saving fails', async () => {
    const onSave = vi.fn().mockRejectedValue({ response: { data: { detail: 'Name taken' } } });
    renderDialog({ onSave });
    fireEvent.change(screen.getByLabelText('Trip name'), { target: { value: 'Paris' } });
    fireEvent.click(screen.getByRole('button', { name: 'Add trip' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Name taken');
    expect(screen.getByRole('button', { name: 'Add trip' })).toBeEnabled();
  });
});
