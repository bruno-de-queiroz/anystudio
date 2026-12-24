import { createContext, useContext, useState, type ReactNode } from 'react';
import type { Equal } from './equal';
import { createSelection, type Selection } from './selection';
import { useStoreValue } from './store';

const Context = createContext<ReturnType<typeof createSelection> | null>(null);

function useSelectionContext() {
  const selection = useContext(Context);
  if (!selection) throw new Error('No SelectionProvider');
  return selection;
}

export function SelectionProvider({ start, children }: { start?: Selection; children: ReactNode }) {
  const [selection] = useState(() => createSelection(start));
  return <Context value={selection}>{children}</Context>;
}

export const useSelection = <T,>(selector: (s: Selection) => T, equal?: Equal<T>): T =>
  useStoreValue(useSelectionContext().store, selector, equal);

export const useSelectionActions = () => useSelectionContext().actions;
