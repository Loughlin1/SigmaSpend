// src/features/ledger/hooks/useRulePreview.js
//
// Asks the backend what a rule would match while it's being written, waiting 300ms
// after the last keystroke. Returns { data, error, pending } for the current rule;
// an answer for an older keyword is never returned.
import { useEffect, useState } from 'react';
import { rulesApi } from '../../../api/client';
import { MIN_KEYWORD_LENGTH } from '../utils/ruleKeyword';

export default function useRulePreview(rule, categoryId) {
  const keyword = rule.keyword.trim();
  const enabled = rule.on && keyword.length >= MIN_KEYWORD_LENGTH;
  const key = `${rule.match_field}|${keyword.toLowerCase()}|${categoryId || ''}`;
  const [result, setResult] = useState(null); // { key, data, error }

  useEffect(() => {
    if (!enabled) return undefined;
    const controller = new AbortController();
    const timer = setTimeout(() => {
      rulesApi
        .preview({ keyword, match_field: rule.match_field, category_id: categoryId || undefined }, { signal: controller.signal })
        .then(data => setResult({ key, data, error: false }))
        .catch(err => {
          if (err?.name === 'CanceledError' || err?.name === 'AbortError') return;
          setResult({ key, data: null, error: true });
        });
    }, 300);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [enabled, keyword, rule.match_field, categoryId, key]);

  if (!enabled) return { data: null, error: false, pending: false };
  const current = result?.key === key ? result : null;
  return { data: current?.data ?? null, error: !!current?.error, pending: !current };
}
