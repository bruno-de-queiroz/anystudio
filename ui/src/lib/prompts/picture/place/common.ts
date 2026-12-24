/* What the texts of a real place share: who is who, the order from left to right and the film's words. */
import { dot } from '../../shared';
import type { FrameInput, PictureSource } from '../types';
import type { PersonFacts, SceneFacts, ThingFacts } from './facts';

export interface Cast {
  people: (PersonFacts & { a: PictureSource })[];
  things: (ThingFacts & { a: PictureSource })[];
}

/** The people and things of the facts with their assets, the people from left to right. */
export function castOf(f: FrameInput, facts: SceneFacts): Cast {
  const withAsset = <T extends { id: string }>(items: T[]) =>
    items.flatMap((x) => {
      const a = f.assets.find((y) => y.id === x.id);
      return a ? [{ ...x, a }] : [];
    });
  const people = withAsset(facts.people).sort((a, b) => a.centreX - b.centreX);
  /* the big things are told before the tiny ones */
  const things = withAsset(facts.things).sort((a, b) => Number(a.tiny) - Number(b.tiny));
  return { people, things };
}

/** Where somebody stands in the row, as the end of "The person ...". Nothing when there is one only. */
export function placeInRow(i: number, n: number): string {
  if (n < 2) return '';
  if (n === 2) return [' on the left', ' on the right'][i]!;
  if (n === 3) return [' on the left', ' in the middle', ' on the right'][i]!;
  if (!i) return ' on the far left';
  return i === n - 1 ? ' on the far right' : `, number ${i + 1} from the left,`;
}

/** One person seen once: cut from the sheet for the side the camera sees. A single photo stays as it is. */
export function onePersonImage(p: Cast['people'][number]): string {
  if (p.a.one) return p.a.i;
  const cut = p.turnDeg < 55 ? 0 : p.turnDeg < 115 ? 1 : 2;
  return `@one${cut}${p.looks === 'left' ? 'l' : 'r'}:${p.id}`;
}

/** Props of the frame that nobody placed: told when they have a note, or when the text gives them to somebody. */
export function carried(f: FrameInput, cast: Cast, does: (name: string) => string): { a: PictureSource; holder: string }[] {
  const placed = new Set([...cast.people, ...cast.things].map((x) => x.a.n));
  return f.assets
    .filter((a) => a.i && a.t === 'Prop' && !placed.has(a.n))
    .flatMap((a) => {
      const holder = cast.people.find((q) => does(q.a.n).toLowerCase().includes(a.n.toLowerCase()));
      return (a.how || '').trim() || holder ? [{ a, holder: holder?.a.n ?? '' }] : [];
    });
}

/** The film's style, light and clothes words, in the order both painters use. */
export const placeWords = (f: FrameInput): string[] => [dot(f.art.style), dot(f.photo.light), dot(f.art.wardrobe)];

const escape = (n: string) => n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const JOINED = /([,;]|\b(and|while|as|but|then))\s*$/i;
const COUNTED = /\b(only|just|exactly) (one|two|three|four|\d)\b|\bone of each\b/i;

/** The sentence's parts, one from each name on, when every person has a part of their own. */
function ownParts(s: string, found: RegExpMatchArray[], own: (n: string) => string): string[] | null {
  if (found.length < 2 || new Set(found.map((m) => own(m[1]!))).size !== found.length) return null;
  const parts = found.map((m, k) => s.slice(k ? m.index : 0, found[k + 1]?.index ?? s.length));
  const separate = parts.every((p, k) => {
    const name = found[k]![1]!.toLowerCase();
    const rest = p.slice(p.toLowerCase().indexOf(name) + name.length);
    return (k === parts.length - 1 || JOINED.test(p)) && rest.replace(JOINED, '').trim().split(/\s+/).filter(Boolean).length > 1;
  });
  return separate ? parts : null;
}

/**
 * What each one does: the text is cut at the names, so nobody gets what somebody else does.
 * "Mara hugs Ben" stays whole, for both. Sentences without a name are for everybody.
 */
export function deeds(ask: string, names: string[]): (name: string) => string {
  const any = new RegExp(`(?<![\\p{L}\\p{N}])(${[...names].sort((a, b) => b.length - a.length).map(escape).join('|')})(?![\\p{L}\\p{N}])`, 'giu');
  const mine: Record<string, string[]> = Object.fromEntries(names.map((n) => [n, [] as string[]]));
  const all: string[] = [];
  const own = (n: string) => names.find((x) => x.toLowerCase() === n.toLowerCase())!;
  for (const raw of ask.match(/[^.!?\n]+[.!?]*/g) || []) {
    const s = raw.trim();
    const found = names.length ? [...s.matchAll(any)] : [];
    if (!found.length) {
      if (s && !COUNTED.test(s)) all.push(dot(s));
      continue;
    }
    const parts = ownParts(s, found, own);
    found.forEach((m, k) => {
      const n = own(m[1]!);
      const t = dot((parts ? parts[k]!.replace(/([,;\s]|\b(and|while|as|but|then))+$/i, '') : s).trim());
      if (!mine[n]!.includes(t)) mine[n]!.push(t);
    });
  }
  return (n) => [...(mine[n] || []), ...all].join(' ');
}
