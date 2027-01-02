// src/features/ledger/utils/transfers.js
// The category whose transactions are matched as transfers, as in services/transfer.py.
const isTransfers = (name) => String(name ?? '').trim().toLowerCase() === 'transfers';

export const isTransfer = (expense) => (
  isTransfers(expense?.category_metadata?.name) || isTransfers(expense?.category_metadata?.parent_name)
);

/** Whether a category filter (comma-separated names, some ending "::direct") includes Transfers. */
export const showsTransfers = (category) => String(category ?? '').split(',')
  .some(name => isTransfers(name.replace(/::direct$/, '')));
