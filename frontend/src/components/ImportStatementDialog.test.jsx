import { describe, it, expect, vi, beforeEach } from 'vitest';
import { act, render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import ImportStatementDialog from './ImportStatementDialog';
import { ingestionApi } from '../api/client';

vi.mock('../api/client', () => ({
  ingestionApi: { uploadStatement: vi.fn(), getProgress: vi.fn() },
}));

const ACCOUNTS = [{ id: 7, account_name: 'Current Account', bank_name: 'Revolut' }];

function renderDialog(props = {}) {
  const onClose = vi.fn();
  const onImported = vi.fn();
  render(
    <MemoryRouter>
      <ImportStatementDialog isOpen onClose={onClose} onImported={onImported} accounts={ACCOUNTS} {...props} />
    </MemoryRouter>,
  );
  return { onClose, onImported };
}

const chooseAccount = () => fireEvent.change(screen.getByRole('combobox'), { target: { value: '7' } });
const chooseFile = () => {
  const file = new File(['date,desc,amount'], 'statement.csv', { type: 'text/csv' });
  fireEvent.change(document.querySelector('input[type="file"]'), { target: { files: [file] } });
  return file;
};

describe('ImportStatementDialog', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    ingestionApi.getProgress.mockResolvedValue({ stages: [] });
  });

  it('renders nothing when closed', () => {
    render(<MemoryRouter><ImportStatementDialog isOpen={false} onClose={vi.fn()} /></MemoryRouter>);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('is an accessible dialog that focuses the account field', () => {
    renderDialog();
    expect(screen.getByRole('dialog', { name: 'Import bank statement' })).toBeInTheDocument();
    expect(screen.getByRole('combobox')).toHaveFocus();
  });

  it('asks for an account and a file before uploading', () => {
    renderDialog();
    fireEvent.click(screen.getByRole('button', { name: 'Import' }));
    expect(screen.getByText('Please select an account')).toBeInTheDocument();
    expect(screen.getByText('Please select at least one file')).toBeInTheDocument();
    expect(ingestionApi.uploadStatement).not.toHaveBeenCalled();
  });

  it('uploads, shows the results and links to the imported transactions', async () => {
    ingestionApi.uploadStatement.mockResolvedValueOnce({
      summary: { added: 12, skipped: 3, categorized: 9, uncategorized: 3, errors: 0, suggested: 2, flagged: 1, import_batch: 'abc123' },
    });
    const { onImported } = renderDialog();
    chooseAccount();
    const file = chooseFile();
    fireEvent.click(screen.getByRole('button', { name: 'Import' }));

    await waitFor(() => expect(screen.getByRole('dialog', { name: 'Import complete' })).toBeInTheDocument());
    expect(ingestionApi.uploadStatement).toHaveBeenCalledWith([file], '7', expect.stringMatching(/^[\w-]{8,64}$/));
    expect(onImported).toHaveBeenCalledOnce();
    expect(screen.getByText(/into/)).toHaveTextContent('Imported 1 file into Current Account.');
    expect(screen.getByText('Added').nextSibling).toHaveTextContent('12');
    expect(screen.getByText('With a suggested category').nextSibling).toHaveTextContent('2');
    expect(screen.getByText('Worth checking').nextSibling).toHaveTextContent('1');

    // Links open only the rows this import added, not the whole account.
    expect(screen.getByRole('link', { name: 'View 12 imported transactions' }))
      .toHaveAttribute('href', '/transactions?account_id=7&import_batch=abc123');
    expect(screen.getByRole('link', { name: 'Categorise 3 uncategorised' }))
      .toHaveAttribute('href', '/transactions?account_id=7&import_batch=abc123&category=Uncategorized');
  });

  it('shows a bar for each stage while importing', async () => {
    let finish;
    ingestionApi.uploadStatement.mockReturnValueOnce(new Promise(resolve => { finish = resolve; }));
    ingestionApi.getProgress.mockResolvedValue({
      stages: [
        { key: 'read', status: 'done', percent: 100 },
        { key: 'suggest', status: 'running', percent: 45 },
        { key: 'check', status: 'waiting', percent: 0 },
      ],
    });
    const { onClose } = renderDialog();
    chooseAccount();
    chooseFile();
    fireEvent.click(screen.getByRole('button', { name: 'Import' }));

    expect(screen.getByRole('dialog', { name: 'Importing into Current Account' })).toBeInTheDocument();
    const suggesting = screen.getByRole('progressbar', { name: 'Suggesting categories' });
    await waitFor(() => expect(suggesting).toHaveAttribute('aria-valuenow', '45'));
    expect(screen.getByRole('progressbar', { name: 'Reading the statement' })).toHaveAttribute('aria-valuetext', 'Done');
    expect(screen.getByRole('progressbar', { name: 'Checking for anything unusual' })).toHaveAttribute('aria-valuetext', 'Waiting');
    expect(ingestionApi.getProgress).toHaveBeenCalledWith(ingestionApi.uploadStatement.mock.calls[0][2]);

    fireEvent.keyDown(document, { key: 'Escape' }); // can't be closed part way
    expect(onClose).not.toHaveBeenCalled();

    await act(async () => finish({ summary: { added: 1, import_batch: 'b' } }));
    expect(screen.getByRole('dialog', { name: 'Import complete' })).toBeInTheDocument();
    expect(screen.queryByRole('progressbar')).not.toBeInTheDocument();
  });

  it('still imports when progress is unavailable', async () => {
    ingestionApi.getProgress.mockRejectedValue(new Error('offline'));
    ingestionApi.uploadStatement.mockResolvedValueOnce({ summary: { added: 1, import_batch: 'b' } });
    renderDialog();
    chooseAccount();
    chooseFile();
    fireEvent.click(screen.getByRole('button', { name: 'Import' }));
    expect(await screen.findByRole('dialog', { name: 'Import complete' })).toBeInTheDocument();
  });

  it('falls back to the account when nothing new was added', async () => {
    ingestionApi.uploadStatement.mockResolvedValueOnce({
      summary: { added: 0, skipped: 8, categorized: 0, uncategorized: 0, errors: 0, import_batch: null },
    });
    renderDialog();
    chooseAccount();
    chooseFile();
    fireEvent.click(screen.getByRole('button', { name: 'Import' }));
    await waitFor(() => expect(screen.getByRole('link', { name: 'View transactions' })).toBeInTheDocument());
    expect(screen.getByRole('link', { name: 'View transactions' })).toHaveAttribute('href', '/transactions?account_id=7');
    expect(screen.queryByRole('link', { name: /Categorise/ })).not.toBeInTheDocument();
  });

  it('hides the review link when everything was categorised', async () => {
    ingestionApi.uploadStatement.mockResolvedValueOnce({ added: 5, skipped: 0, categorized: 5, uncategorized: 0, errors: 0 });
    renderDialog();
    chooseAccount();
    chooseFile();
    fireEvent.click(screen.getByRole('button', { name: 'Import' }));
    await waitFor(() => expect(screen.getByRole('link', { name: /View .*transactions/ })).toBeInTheDocument());
    expect(screen.queryByRole('link', { name: /Categorise/ })).not.toBeInTheDocument();
  });

  it('shows the server error and stays open when the upload fails', async () => {
    ingestionApi.uploadStatement.mockRejectedValueOnce({ response: { data: { detail: 'Unrecognised CSV format' } } });
    const { onClose, onImported } = renderDialog();
    chooseAccount();
    chooseFile();
    fireEvent.click(screen.getByRole('button', { name: 'Import' }));
    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('Unrecognised CSV format'));
    expect(document.querySelector('input[type="file"]').files).toHaveLength(1); // ready to try again
    expect(screen.queryByRole('progressbar')).not.toBeInTheDocument();
    expect(onClose).not.toHaveBeenCalled();
    expect(onImported).not.toHaveBeenCalled();
  });

  it('closes on Escape and from the close button', () => {
    const { onClose } = renderDialog();
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole('button', { name: 'Close' }));
    expect(onClose).toHaveBeenCalledTimes(2);
  });

  it('"Import another" returns to the form', async () => {
    ingestionApi.uploadStatement.mockResolvedValueOnce({ added: 1, skipped: 0, categorized: 1, uncategorized: 0, errors: 0 });
    renderDialog();
    chooseAccount();
    chooseFile();
    fireEvent.click(screen.getByRole('button', { name: 'Import' }));
    await waitFor(() => expect(screen.getByRole('button', { name: 'Import another' })).toBeInTheDocument());
    fireEvent.click(screen.getByRole('button', { name: 'Import another' }));
    expect(screen.getByRole('dialog', { name: 'Import bank statement' })).toBeInTheDocument();
  });
});
