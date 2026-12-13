// src/features/ledger/components/RuleBuilder.jsx
//
// "Always file transactions containing [keyword] as <category>", shown under the
// category in the transaction panel. The keyword starts as a suggestion and can be
// edited; a live preview shows what the rule would match before anything is saved.
import { useId } from 'react';
import { formatLedgerDate } from '../utils/ledgerFormat';
import { ruleProblem, suggestRuleKeyword } from '../utils/ruleKeyword';

const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

// `preview` comes from useRulePreview in the panel, which also needs it to decide
// whether the rule can be saved.
export default function RuleBuilder({ rule, onChange, description, notes, categoryId, categoryLabel, preview }) {
  const id = useId();
  const { data } = preview;

  const set = (patch) => onChange({ ...rule, ...patch });
  const toggle = (on) => {
    if (on && !rule.keyword) {
      const source = rule.match_field === 'notes' ? notes : description;
      set({ on, keyword: suggestRuleKeyword(source) || source.trim().toLowerCase().slice(0, 40) });
    } else {
      set({ on });
    }
  };

  const problem = ruleProblem(rule, categoryId, data);

  return (
    <div className={`tx-rule${rule.on ? ' tx-rule--on' : ''}`}>
      <label className="tx-check">
        <input type="checkbox" checked={rule.on} onChange={e => toggle(e.target.checked)} />
        <span>Make a rule for transactions like this</span>
      </label>

      {rule.on && (
        <div className="tx-rule__body">
          <p className="tx-rule__sentence">
            <span>File transactions whose</span>
            <select
              aria-label="Match in"
              value={rule.match_field}
              onChange={e => set({ match_field: e.target.value })}
              className="tx-rule__field"
            >
              <option value="description">description</option>
              <option value="notes">notes</option>
            </select>
            <span>contains</span>
          </p>
          <input
            id={`${id}-kw`}
            type="text"
            className="tx-rule__keyword"
            aria-label="Rule keyword"
            aria-describedby={`${id}-status`}
            value={rule.keyword}
            onChange={e => set({ keyword: e.target.value })}
            spellCheck={false}
          />
          <p className="tx-rule__sentence">as <strong>{categoryLabel || 'the category above'}</strong>.</p>

          <div id={`${id}-status`} className="tx-rule__preview" aria-live="polite">
            {problem ? (
              <span className="tx-rule__problem">{problem}</span>
            ) : preview.pending ? (
              <span className="tx-rule__muted">Checking matches…</span>
            ) : preview.error ? (
              <span className="tx-rule__problem">Couldn’t check matches. You can still save the rule.</span>
            ) : (
              <PreviewSummary data={data} />
            )}
          </div>

          {data && !problem && data.uncategorised_count > 0 && (
            <label className="tx-check">
              <input type="checkbox" checked={rule.apply} onChange={e => set({ apply: e.target.checked })} />
              <span>
                Also file the {plural(data.uncategorised_count, 'uncategorised transaction')} it matches now.
                Ones already sorted stay as they are.
              </span>
            </label>
          )}
        </div>
      )}
    </div>
  );
}

function PreviewSummary({ data }) {
  if (data.match_count === 0) {
    return <span className="tx-rule__muted">Matches nothing yet. It will apply to future imports.</span>;
  }
  const parts = [];
  if (data.same_category_count) parts.push(`${data.same_category_count} already filed there`);
  if (data.uncategorised_count) parts.push(`${data.uncategorised_count} uncategorised`);
  if (data.other_category_count) parts.push(`${data.other_category_count} in other categories`);
  return (
    <>
      <span>
        Matches <strong>{plural(data.match_count, 'transaction')}</strong>
        {parts.length > 0 && `: ${parts.join(', ')}`}.
      </span>
      <ul className="tx-rule__examples">
        {data.examples.slice(0, 3).map(e => (
          <li key={e.id}>
            <span className="tx-rule__ex-date">{formatLedgerDate(e.date).short}</span>
            <span className="tx-rule__ex-desc" title={e.description}>{e.description}</span>
            <span className={`tx-rule__ex-cat${e.category_name ? '' : ' tx-rule__ex-cat--none'}`}>
              {e.category_name || 'Uncategorised'}
            </span>
          </li>
        ))}
      </ul>
    </>
  );
}
