import { createContext, useContext } from 'react';
import type { GenerateValues } from '../components/organisms';
import type { FloorRoom } from '../lib/rooms';
import type { Id, Project, View } from '../model';
import type { Changed } from './tools';

export interface ViewDraft {
  id?: Id;
  n: string;
  say?: string;
  multi?: View['multi'];
  forms?: string;
  pics: { i: string; use: string; as?: 'look' | 'plan' | '' }[];
  room?: FloorRoom;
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
  words(what: { frame: number } | { asset: Id; state: Id; draft: ViewDraft }): string;
}

const Context = createContext<Make | null>(null);
export const MakeProvider = Context.Provider;

export function useMake(): Make {
  const make = useContext(Context);
  if (!make) throw new Error('No MakeProvider');
  return make;
}
