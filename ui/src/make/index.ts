/**
 * The one way in which a screen has something made. A screen says what; the prompts, the 3D stage
 * and the server calls behind it are not its concern. The app gives the real one, tests a fake.
 */
import { createContext, useContext } from 'react';
import type { GenerateValues } from '../components/organisms';
import type { Id, View } from '../model';

/** A view that is new or made again. Without `id` it is added to the state. */
export interface ViewDraft {
  id?: Id;
  n: string;
  say?: string;
  multi?: View['multi'];
  /** The other forms a prop can take. */
  forms?: string;
  /** Reference pictures and how to use each one. */
  pics: { i: string; use: string }[];
  knobs: GenerateValues;
}

export interface Make {
  /** The picture of a frame. */
  picture(frame: number, knobs: GenerateValues): Promise<void>;
  /** The empty place from the camera of a frame. */
  place(frame: number): Promise<void>;
  /** One view of a state. */
  view(asset: Id, state: Id, draft: ViewDraft): Promise<void>;
  /** All views of a state again, after its words or size changed. */
  views(asset: Id, state: Id): Promise<void>;
  /** The short clip of one frame. */
  preview(frame: number, knobs?: GenerateValues): Promise<void>;
  /** The clip that starts at this frame. */
  clip(frame: number, knobs?: GenerateValues): Promise<void>;
  /** Everything that is missing, then the film. */
  run(): Promise<void>;
  stop(uid?: string): Promise<void>;
  /** The text a frame's or a view's picture model will get. */
  words(what: { frame: number } | { asset: Id; state: Id; draft: ViewDraft }): string;
}

const Context = createContext<Make | null>(null);
export const MakeProvider = Context.Provider;

export function useMake(): Make {
  const make = useContext(Context);
  if (!make) throw new Error('No MakeProvider');
  return make;
}
