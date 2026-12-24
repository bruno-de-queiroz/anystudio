/**
 * What a frame can have done that the Make contract does not say yet, and what only it knows about clips.
 * The app gives what it has; a button whose function is missing does not show.
 */
import { createContext, useContext } from 'react';
import type { AssetType, Id, Project } from '../../model';

export interface ClipInfo {
  /** The files that are made, inside the film's folder. */
  preview?: string;
  full?: string;
  /** What H3 receives, and how much goes with it. */
  words?: string;
  images?: number;
  sounds?: number;
}

export interface FrameMore {
  clipInfo?(project: Project, frame: number): ClipInfo;
  /** Assets and camera from the picture; the result is `frame.found`. */
  extract?(frame: number): Promise<void>;
  useFound?(frame: number): Promise<void>;
  /** Rebuilds the last picture of the clip and starts a new frame from it. */
  continueClip?(frame: number): Promise<void>;
  changeEnd?(frame: number): Promise<void>;
  nextTry?(frame: number): Promise<void>;
  nextUse?(frame: number): Promise<void>;
  newAsset?(type: AssetType, added: (asset: Id, state?: Id) => void): void;
  library?(type: AssetType, added: (asset: Id, state?: Id) => void): void;
}

const Context = createContext<FrameMore>({});
export const FrameMoreProvider = Context.Provider;
export const useMore = () => useContext(Context);
