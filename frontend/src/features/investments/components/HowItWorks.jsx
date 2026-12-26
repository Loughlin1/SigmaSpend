// A section's one-line summary, with a "How this works" link that shows the longer
// explanation underneath when you want it.
import { useId, useState } from 'react';

export default function HowItWorks({ summary, children }) {
  const [open, setOpen] = useState(false);
  const id = useId();
  return (
    <>
      <p className="dash-card__subtitle">
        {summary}{' '}
        <button type="button" className="link-button inv-how" aria-expanded={open} aria-controls={id}
          onClick={() => setOpen(o => !o)}>
          {open ? 'Hide' : 'How this works'}
        </button>
      </p>
      <div id={id} className="inv-how__more" hidden={!open}>{children}</div>
    </>
  );
}
