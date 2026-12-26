import { createContext, useContext } from 'react';
import type { GenerateValues } from '../components/organisms';
import type { Id, Project, View } from '../model';
import type { Changed } from './tools';

export interface ViewDraft {
  id?: Id;
  n: string;
  say?: string;
  multi?: View['multi'];
  forms?: string;
  pics: { i: string; use: string; as?: 'look' | 'prop' | '' }[];
  knobs: GenerateValues;
  camera?: unknown;
  remake?: boolean;
}

export interface Make {
  picture(frame: number, knobs: GenerateValues): Promise<void>;
  place(frame: number): Promise<void>;
  view(asset: Id, state: Id, draft: ViewDraft): Promise<void>;
  views(asset: Id, state: Id): Promise<void>;
  preview(frame: number, knobs?: GenerateValues): Promise<void>;
  clip(frame: number, knobs?: GenerateValues): Promise<void>;
  run(): Promise<void>;
  changedBy(before: Project): Changed;
  again(changed: Changed): Promise<void>;
  stop(uid?: string): Promise<void>;
  /** What the image model gets for a frame as it is now: its text and the names of its pictures. */
  received(frame: number): Promise<string>;
}

const Context = createContext<Make | null>(null);
export const MakeProvider = Context.Provider;

export function useMake(): Make {
  const make = useContext(Context);
  if (!make) throw new Error('No MakeProvider');
  return make;
}
