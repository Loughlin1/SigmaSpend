// src/components/ImportProgress.jsx
//
// What a running statement import is doing: a bar for each stage, kept up to date by asking
// the server. If it can't say (a request fails, say), the bars stay as they last were.
import { useEffect, useRef, useState } from 'react';
import { ingestionApi } from '../api/client';
import '../styles/importProgress.css';

const ASK_EVERY_MS = 300;

const STAGES = [
  { key: 'read', label: (files) => (files > 1 ? `Reading ${files} statements` : 'Reading the statement') },
  { key: 'suggest', label: () => 'Suggesting categories' },
  { key: 'check', label: () => 'Checking for anything unusual' },
];

const STATUS_TEXT = { waiting: 'Waiting', done: 'Done', skipped: 'Not needed' };

export default function ImportProgress({ importId, fileCount }) {
  const [progress, setProgress] = useState({ read: { status: 'running', percent: 0 } });
  const boxRef = useRef(null);

  // The button that started the import is gone, so bring keyboard and screen reader users here.
  useEffect(() => { boxRef.current?.focus(); }, []);

  useEffect(() => {
    let stopped = false;
    let timer;
    const ask = async () => {
      try {
        const { stages } = await ingestionApi.getProgress(importId);
        // None means it hasn't started yet, or has just finished.
        if (!stopped && stages.length) setProgress(Object.fromEntries(stages.map(s => [s.key, s])));
      } catch {
        // Only the bars depend on this; the import itself reports its own errors.
      }
      if (!stopped) timer = setTimeout(ask, ASK_EVERY_MS);
    };
    ask();
    return () => { stopped = true; clearTimeout(timer); };
  }, [importId]);

  return (
    <div className="import-progress" ref={boxRef} tabIndex={-1}>
      <ol className="import-progress__stages">
        {STAGES.map(({ key, label }) => {
          const { status, percent } = progress[key] ?? { status: 'waiting', percent: 0 };
          const name = label(fileCount);
          const text = STATUS_TEXT[status] ?? `${percent}%`;
          return (
            <li key={key} className={`import-progress__stage import-progress__stage--${status}`}>
              <div className="import-progress__head">
                <span>{name}</span>
                <span className="import-progress__status">{text}</span>
              </div>
              <div
                className="import-progress__track"
                role="progressbar"
                aria-label={name}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={percent}
                aria-valuetext={text}
              >
                <div className="import-progress__bar" style={{ width: `${percent}%` }} />
              </div>
            </li>
          );
        })}
      </ol>
      <p className="import-progress__note">Keep this page open until it finishes.</p>
    </div>
  );
}
