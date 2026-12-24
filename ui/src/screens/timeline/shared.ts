import { createContext, useContext } from 'react';

export type Asking = { kind: 'frame' | 'transition'; id: number } | null;

export const AskContext = createContext<(asking: Asking) => void>(() => undefined);
export const useAsk = () => useContext(AskContext);

export interface Carried {
  kind: 'frame' | 'scene';
  id: number;
}

let carried: Carried | null = null;
export const carry = (c: Carried | null) => void (carried = c);
export const carrying = (): Carried | null => carried;
