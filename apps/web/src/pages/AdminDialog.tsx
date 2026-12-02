import { useEffect, useRef } from 'react';
import type { ReactNode } from 'react';
import { AdminIcon } from './AdminIcon';

export function AdminDialog({ open, title, onClose, children, drawer = false }: { open: boolean; title: string; onClose: () => void; children: ReactNode; drawer?: boolean }) {
  const ref = useRef<HTMLDialogElement>(null);
  const closeRef = useRef(onClose); closeRef.current = onClose;
  useEffect(() => {
    const dialog = ref.current!;
    if (!open) return;
    const previous = document.activeElement;
    dialog.showModal();
    (dialog.querySelector<HTMLInputElement>('input:not([readonly])') ?? dialog.querySelector<HTMLButtonElement>('button'))?.focus();
    return () => { dialog.close(); if (previous instanceof HTMLElement && previous.isConnected) previous.focus(); };
  }, [open]);
  return <dialog ref={ref} aria-label={title} className={`admin-modal${drawer ? ' admin-drawer' : ''}`} onCancel={(event) => { event.preventDefault(); closeRef.current(); }}>
    <div className="modal-heading"><h2>{title}</h2><button type="button" className="icon-button" aria-label={`Đóng ${title}`} onClick={onClose}><AdminIcon name="close" /></button></div>
    <div className="modal-content">{children}</div>
  </dialog>;
}
