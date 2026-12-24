/** Ctrl+Z and Ctrl+Shift+Z, except where the keys mean something else: in a text field and in the 3D view. */
import { useEffect } from 'react';
import { useFilmActions } from '../state';

/** A screen marks what has its own undo with data-own-keys. */
const OWN_KEYS = 'textarea, select, input:not([type=checkbox], [type=radio], [type=range], [type=button]), [data-own-keys]';

export function useUndoKeys() {
  const { undo, redo } = useFilmActions();
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey) || e.altKey || e.key.toLowerCase() !== 'z' || e.defaultPrevented) return;
      const at = e.target as HTMLElement;
      if (at.isContentEditable || at.closest?.(OWN_KEYS)) return;
      e.preventDefault();
      if (e.shiftKey) redo();
      else undo();
    };
    document.addEventListener('keydown', key);
    return () => document.removeEventListener('keydown', key);
  }, [undo, redo]);
}
