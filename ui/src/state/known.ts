import type { Asset, Id, Project } from '../model';
import { resolvedAt } from './selectors';

const KNOWN: Record<string, string> = { Character: 'person', Background: 'place' };
const MOST_KNOWN = 8;

type State = Asset['states'][number];
const label = (a: Asset, s: State) => (a.t === 'Character' && a.states.length > 1 ? `${a.n} / ${s.n}` : a.n);

/** What the vision model may recognise in a picture of this frame: every state of a character, and what is linked first. It is not told of the
 * props, or it finds them where they are not: see namedState. */
export function knownFor(p: Project, frame: number) {
  const mine = new Map(resolvedAt(p, { level: 'frame', id: frame }).map((r) => [r.asset.id, r.state]));
  return p.assets
    .filter((a) => KNOWN[a.t])
    .sort((a, b) => Number(mine.has(b.id)) - Number(mine.has(a.id)))
    .flatMap((a) => (a.t === 'Character' ? a.states : [mine.get(a.id) ?? a.states[0]!]).map((s) => ({ a, s })))
    .filter(({ s }) => s.views[0]?.i)
    .slice(0, MOST_KNOWN)
    .map(({ a, s }) => ({ name: label(a, s), type: KNOWN[a.t], image: s.views[0]!.i }));
}

const kindOfThing = (name: string) => name.trim().toLowerCase().split(/\s+/).at(-1);

/** The name and the state that the model meant. A "wooden stove" is the prop Stove, when there is one stove. */
export function namedState(p: Project, type: string, name: string): { n: string; s?: Id } {
  for (const a of p.assets)
    if (a.t === type) for (const s of a.states) if (label(a, s) === name) return { n: a.n, ...(a.states.length > 1 && a.t === 'Character' && { s: s.id }) };
  const same = type === 'Prop' ? p.assets.filter((a) => a.t === type && kindOfThing(a.n) === kindOfThing(name)) : [];
  return { n: same.length === 1 ? same[0]!.n : name };
}
