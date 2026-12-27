// A word or label with its meaning in a tooltip: on hover, keyboard focus or tap. The tooltip
// is drawn over the page rather than inside its parent, so a scrolling table can't cut it off.
import { useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import '../../styles/term.css';

const WIDTH = 260;
const EDGE = 8;     // kept clear at the sides of the window
const ROOM = 150;   // with less space than this underneath, it opens above

// Closes the tooltip that's open, so there's only ever one.
let closeCurrent = null;

function placeBy(el) {
  const r = el.getBoundingClientRect();
  const left = Math.max(EDGE, Math.min(r.left, window.innerWidth - WIDTH - EDGE));
  return window.innerHeight - r.bottom < ROOM && r.top > ROOM
    ? { left, bottom: window.innerHeight - r.top }
    : { left, top: r.bottom };
}

export default function Term({ children, meaning }) {
  const id = useId();
  const ref = useRef(null);
  const [place, setPlace] = useState(null); // null while closed
  const isOpen = place !== null;
  const close = () => setPlace(null);
  const open = () => {
    closeCurrent?.();
    closeCurrent = close;
    setPlace(placeBy(ref.current));
  };

  useEffect(() => {
    if (!isOpen) return undefined;
    const follow = () => setPlace(placeBy(ref.current));
    const onKey = (e) => { if (e.key === 'Escape') setPlace(null); };
    window.addEventListener('scroll', follow, true);
    window.addEventListener('resize', follow);
    document.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('scroll', follow, true);
      window.removeEventListener('resize', follow);
      document.removeEventListener('keydown', onKey);
    };
  }, [isOpen]);

  return (
    <span onMouseEnter={open} onMouseLeave={close}>
      <button ref={ref} type="button" className="term" aria-describedby={isOpen ? id : undefined}
        onFocus={open} onBlur={close} onClick={open}>
        {children}
      </button>
      {isOpen && createPortal(
        <div className="term-tip" style={{ ...place, width: WIDTH }}>
          <div id={id} role="tooltip" className="term-tip__text">{meaning}</div>
        </div>,
        document.body,
      )}
    </span>
  );
}
