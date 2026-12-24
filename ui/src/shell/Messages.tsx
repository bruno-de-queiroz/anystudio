/** Passes the one message of the overlay on to the Toaster. */
import { useEffect } from 'react';
import { toaster } from '../components';
import { useOverlay, useOverlayActions } from '../state';

export function Messages() {
  const toast = useOverlay((s) => s.toast);
  const { dismiss, undoToast } = useOverlayActions();
  useEffect(() => {
    if (!toast) return;
    const id = String(toast.id);
    const { undo, action } = toast;
    const button = undo
      ? { label: 'Undo', onAction: undoToast }
      : action && { label: action.label, onAction: () => (dismiss(), action.run()) };
    toaster(toast.text, { id, type: toast.bad ? 'error' : 'default', action: button });
    return () => toaster.dismiss(id);
  }, [toast, dismiss, undoToast]);
  return null;
}
