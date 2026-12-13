// src/components/ui/Toast.jsx
//
// Lightweight, non-blocking notification. Auto-dismisses after `duration` ms.
// Used instead of a modal for routine confirmations ("Categorized 12 transactions").
import { useEffect } from 'react';
import '../../styles/toast.css';

// `action` adds a button such as { label: 'Undo', onClick }; clicking it also dismisses.
export default function Toast({ message, variant = 'success', duration = 4000, onDismiss, action = null }) {
  useEffect(() => {
    if (!message || !duration) return undefined;
    const timer = setTimeout(() => onDismiss?.(), duration);
    return () => clearTimeout(timer);
  }, [message, duration, onDismiss]);

  if (!message) return null;

  return (
    <div className={`toast toast--${variant}`} role={variant === 'danger' ? 'alert' : 'status'}>
      <span className="toast__icon" aria-hidden="true">{variant === 'danger' ? '⚠️' : '✓'}</span>
      <span className="toast__message">{message}</span>
      {action && (
        <button type="button" className="toast__action" onClick={() => { action.onClick(); onDismiss?.(); }}>
          {action.label}
        </button>
      )}
      <button type="button" className="toast__close" aria-label="Dismiss notification" onClick={() => onDismiss?.()}>
        ×
      </button>
    </div>
  );
}
