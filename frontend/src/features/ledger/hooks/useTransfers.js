// src/features/ledger/hooks/useTransfers.js
//
// Transfers whose other side isn't here: { unmatched, likely }, where likely ones might match
// an uncategorised transaction. Null until loaded.
import { useCallback, useEffect, useState } from 'react';
import { transfersApi } from '../../../api/client';

export default function useTransfers() {
  const [summary, setSummary] = useState(null);

  // An extra: if it can't load, the ledger simply doesn't mention transfers.
  const reload = useCallback(() => transfersApi.summary()
    .then(setSummary)
    .catch(err => console.error('Failed loading transfers', err)), []);

  useEffect(() => { reload(); }, [reload]);

  return { summary, reload };
}
