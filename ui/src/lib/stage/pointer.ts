export function follow(move: (e: PointerEvent) => void, end: () => void): () => void {
  const ends = ['pointerup', 'pointercancel', 'blur'] as const;
  const stop = () => {
    removeEventListener('pointermove', onMove);
    ends.forEach((k) => removeEventListener(k, up));
  };
  const up = () => {
    stop();
    end();
  };
  const onMove = (e: PointerEvent) => (e.pointerType !== 'touch' && !e.buttons ? up() : move(e));
  addEventListener('pointermove', onMove);
  ends.forEach((k) => addEventListener(k, up));
  return stop;
}

export function isUndoKey(e: KeyboardEvent): boolean {
  if (!(e.ctrlKey || e.metaKey) || e.shiftKey || e.altKey || e.key.toLowerCase() !== 'z') return false;
  const t = e.target as HTMLElement | null;
  return !(t?.isContentEditable || t?.matches?.('textarea,select,input:not([type=checkbox],[type=radio],[type=range])'));
}
