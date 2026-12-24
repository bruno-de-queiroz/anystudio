import { useEffect, useRef, type ReactNode } from 'react';
import { Button } from './Button';

export interface DialogProps {
  open: boolean;
  /** Escape, or the browser closing it. */
  onClose: () => void;
  /** vw2: nearly the whole window. */
  size?: 'big' | 'big vw2' | 'full';
  children: ReactNode;
}

export function Dialog({ open, onClose, size, children }: DialogProps) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    else if (!open && d.open) d.close();
  }, [open]);
  return (
    <dialog ref={ref} className={size} onClose={() => open && onClose()}>
      {open ? children : null}
    </dialog>
  );
}

export interface ConfirmDialogProps {
  open: boolean;
  title: string;
  /** The button that does it. */
  action: string;
  onConfirm: () => void;
  onCancel: () => void;
  danger?: boolean;
  /** Why it can't be done now. */
  error?: string;
  children?: ReactNode;
}

export function ConfirmDialog(p: ConfirmDialogProps) {
  return (
    <Dialog open={p.open} onClose={p.onCancel}>
      <h2>{p.title}</h2>
      {p.children}
      <p className="bad" role="alert">
        {p.error}
      </p>
      <div className="row end">
        <Button onClick={p.onCancel}>Cancel</Button>
        <Button variant={p.danger ? 'danger' : 'go'} onClick={p.onConfirm}>
          {p.action}
        </Button>
      </div>
    </Dialog>
  );
}
