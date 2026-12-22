import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { createPortal } from 'react-dom';
import { AlertTriangle, Info, X } from 'lucide-react';
import { dialogQueue } from '../services/dialog.js';
import './dialog.css';

export default function DialogHost() {
  const current = useSyncExternalStore(dialogQueue.subscribe, dialogQueue.getSnapshot);
  return current ? <DialogCard key={current.id} current={current} /> : null;
}

function DialogCard({ current }) {
  const ref = useRef(null);
  const [value, setValue] = useState(current.defaultValue || '');
  const finish = value => dialogQueue.settle(current.id, value);
  const cancel = () => finish(current.kind === 'prompt' ? null : false);
  useEffect(() => {
    const previousFocus = document.activeElement;
    const previousOverflow = document.body.style.overflow;
    const element = ref.current;
    document.body.style.overflow = 'hidden';
    element.showModal();
    element.querySelector('[data-initial-focus]')?.focus();
    return () => {
      element.close();
      document.body.style.overflow = previousOverflow;
      if (previousFocus?.isConnected) previousFocus.focus?.();
    };
  }, []);
  const Icon = current.destructive ? AlertTriangle : Info;
  return createPortal(
    <dialog ref={ref} className="app-dialog" aria-labelledby={`dialog-title-${current.id}`} aria-describedby={`dialog-message-${current.id}`}
      onCancel={event => { event.preventDefault(); cancel(); }}>
      <form className="app-dialog-content" onSubmit={event => { event.preventDefault(); finish(current.kind === 'prompt' ? value.trim() : true); }}>
        <button type="button" className="app-dialog-close" aria-label="Close dialog" onClick={cancel}><X size={20} /></button>
        <div className={`app-dialog-icon ${current.destructive ? 'app-dialog-danger' : ''}`}><Icon size={26} aria-hidden="true" /></div>
        <p className="app-dialog-brand">CHOPASAP</p>
        <h2 id={`dialog-title-${current.id}`}>{current.title}</h2>
        <p className="app-dialog-message" id={`dialog-message-${current.id}`}>{current.message}</p>
        {current.kind === 'prompt' && <label className="app-dialog-field">{current.inputLabel}
          <textarea data-initial-focus rows={3} required={current.required} maxLength={current.maxLength || 1000} value={value} onChange={event => setValue(event.target.value)} placeholder={current.placeholder || ''} />
        </label>}
        <div className="app-dialog-actions">
          {current.kind !== 'alert' && <button type="button" data-initial-focus={current.kind === 'confirm' ? '' : undefined} className="app-dialog-secondary" onClick={cancel}>{current.cancelLabel}</button>}
          <button type="submit" disabled={current.kind === 'prompt' && current.required && !value.trim()} data-initial-focus={current.kind === 'alert' ? '' : undefined} className={`app-dialog-primary ${current.destructive ? 'app-dialog-destructive' : ''}`}>{current.confirmLabel}</button>
        </div>
      </form>
    </dialog>, document.body
  );
}
