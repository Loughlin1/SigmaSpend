// src/features/ledger/hooks/useSuggestions.js
//
// Suggested categories for uncategorised transactions: how many are waiting, and accepting,
// rejecting or undoing them. Each transaction's own suggestion comes with it from the API.
import { useCallback, useEffect, useState } from 'react';
import { suggestionsApi } from '../../../api/client';

export default function useSuggestions() {
  // { pending, confident, uncategorised, confident_from }, or null until loaded
  const [summary, setSummary] = useState(null);
  const [finding, setFinding] = useState(false);

  // Suggestions are an extra: if they can't load, the ledger simply shows none.
  const reload = useCallback(() => suggestionsApi.summary()
    .then(setSummary)
    .catch(err => console.error('Failed loading suggestions', err)), []);

  useEffect(() => { reload(); }, [reload]);

  const find = useCallback(async () => {
    setFinding(true);
    try {
      const found = await suggestionsApi.refresh();
      setSummary(found);
      return found;
    } finally {
      setFinding(false);
    }
  }, []);

  return { summary, finding, reload, find };
}
