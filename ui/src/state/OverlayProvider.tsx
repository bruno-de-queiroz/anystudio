import { createContext, useContext, useState, type ReactNode } from 'react';
import type { Equal } from './equal';
import { createOverlay } from './overlay';
import { useStoreValue } from './store';

type Overlay = ReturnType<typeof createOverlay>;
const Context = createContext<Overlay | null>(null);

function useOverlayContext() {
  const overlay = useContext(Context);
  if (!overlay) throw new Error('No OverlayProvider');
  return overlay;
}

export function OverlayProvider({ children }: { children: ReactNode }) {
  const [overlay] = useState(createOverlay);
  return <Context value={overlay}>{children}</Context>;
}

export const useOverlay = <T,>(selector: (s: ReturnType<Overlay['store']['get']>) => T, equal?: Equal<T>): T =>
  useStoreValue(useOverlayContext().store, selector, equal);

export const useOverlayActions = () => useOverlayContext().actions;
