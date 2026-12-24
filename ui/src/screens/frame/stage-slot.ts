/**
 * What the 3D view in the camera tab gets. The screen renders the `stage` element inside this context. The view
 * reads the frame (camera, stage, texture) from the film itself, draws on its own canvas, and tells here what the
 * buttons around it can do.
 */
import { createContext, useContext } from 'react';
import type { Id } from '../../model';

/** What the buttons over and beside the view ask of it. */
export interface StageCommands {
  /** Drops the looked-at view and shows the camera again. */
  back(): void;
  /** The camera goes where the view looks from. */
  put(): void;
  reset(): void;
  /** The last change to a figure. */
  undo(): void;
  /** Reads camera and people again, or finds other places and poses. */
  findAgain(): void;
  regeneratePlace(): void;
  /** A pose in words. again: the same words, another try. */
  pose(asset: Id, words: string, again?: boolean): void;
  /** Puts somebody into the place who is not in it yet. */
  place(asset: Id): void;
  lookAt(asset: Id): void;
}

/** What the view knows and the screen shows. */
export interface StageReport {
  /** The view was moved away from the camera. */
  looking: boolean;
  /** There is a 3D set: a texture, and props can stand in it. */
  staged: boolean;
  /** The place can be painted again from this camera. */
  ownPlace: boolean;
  canUndo: boolean;
}

export interface StageSlot {
  frame: number;
  /** Something is being made: what would change the picture waits. */
  busy: boolean;
  /** Draw the poses as the picture model gets them. */
  controlNet: boolean;
  report(state: StageReport): void;
  /** Returns what takes the commands away again. */
  provide(commands: StageCommands): () => void;
}

const Context = createContext<StageSlot | null>(null);
export const StageSlotProvider = Context.Provider;

export function useStageSlot(): StageSlot {
  const slot = useContext(Context);
  if (!slot) throw new Error('No camera tab');
  return slot;
}
