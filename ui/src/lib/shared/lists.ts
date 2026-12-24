import { clamp } from './math';

/** Moves one item of a list to a new place. */
export function move<T>(list: readonly T[], from: number, to: number): T[] {
  const out = [...list];
  const [item] = out.splice(from, 1);
  out.splice(clamp(to, 0, out.length), 0, item!);
  return out;
}
