import { createContext, useContext } from 'react';
import type { Project } from '../../model';

export interface ClipInfo {
  preview?: string;
  full?: string;
  words?: string;
  images?: number;
  sounds?: number;
}

export interface FrameMore {
  clipInfo?(project: Project, frame: number): ClipInfo;
  choosePicture?(frame: number, change: () => void): void;
  extract?(frame: number): Promise<void>;
  useFound?(frame: number): Promise<void>;
  continueClip?(frame: number): Promise<void>;
  changeEnd?(frame: number): Promise<void>;
  nextTry?(frame: number): Promise<void>;
  nextUse?(frame: number): Promise<void>;
}

const Context = createContext<FrameMore>({});
export const FrameMoreProvider = Context.Provider;
export const useMore = () => useContext(Context);
