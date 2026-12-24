/** What the timeline's rows share: the question a row asks, and what is carried by a drag. Kept out of React state. */
import { createContext, useContext } from 'react';

/** A question for the screen: delete a frame or scene, or change the transition after a frame. */
export type Asking = { kind: 'frame' | 'scene' | 'transition'; id: number } | null;

/** The setter is stable, so rows that only ask never draw again because of it. */
export const AskContext = createContext<(asking: Asking) => void>(() => undefined);
export const useAsk = () => useContext(AskContext);

/** A frame or a scene that a drag carries. One drag at a time, so a module variable is enough. */
export interface Carried {
  kind: 'frame' | 'scene';
  id: number;
}

let carried: Carried | null = null;
export const carry = (c: Carried | null) => void (carried = c);
export const carrying = (): Carried | null => carried;
