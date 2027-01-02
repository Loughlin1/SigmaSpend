// src/features/ledger/utils/flags.js
const LABELS = { duplicate: 'Possible duplicate', amount: 'Unusual amount', category: 'Check category' };

export const flagLabel = (kind) => LABELS[kind] ?? 'Worth checking';
