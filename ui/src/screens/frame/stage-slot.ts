import { createContext, useContext } from 'react';
import type { Id } from '../../model';

export interface StageCommands {
  back(): void;
  put(): void;
  reset(): void;
  undo(): void;
  readPicture(): void;
  regeneratePlace(): void;
  measurePlace(): void;
  pose(asset: Id, words: string, again?: boolean): void;
  place(asset: Id): void;
  lookAt(asset: Id): void;
}

export interface StageReport {
  looking: boolean;
  staged: boolean;
  ownPlace: boolean;
  canUndo: boolean;
  measured?: string; // the size of the place in words
}

export interface StageSlot {
  frame: number;
  busy: boolean;
  controlNet: boolean;
  sizes: boolean;
  report(state: StageReport): void;
  provide(commands: StageCommands): () => void;
}

const Context = createContext<StageSlot | null>(null);
export const StageSlotProvider = Context.Provider;

export function useStageSlot(): StageSlot {
  const slot = useContext(Context);
  if (!slot) throw new Error('No camera tab');
  return slot;
}
