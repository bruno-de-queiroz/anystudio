import type { FrameInput, PictureSource } from '../types';
import type { PersonFacts, SceneFacts, ThingFacts } from './facts';

export interface Cast {
  people: (PersonFacts & { a: PictureSource })[];
  things: (ThingFacts & { a: PictureSource })[];
}

export function castOf(f: FrameInput, facts: SceneFacts): Cast {
  const withAsset = <T extends { id: string }>(items: T[]) =>
    items.flatMap((x) => {
      const a = f.assets.find((y) => y.id === x.id);
      return a ? [{ ...x, a }] : [];
    });
  return { people: withAsset(facts.people), things: withAsset(facts.things).sort((a, b) => Number(a.tiny) - Number(b.tiny)) };
}

/** Props that nobody put in the view come in only with a note that says how they are used. */
export function noted(f: FrameInput, cast: Cast): PictureSource[] {
  const placed = new Set([...cast.things, ...f.standing].map((x) => x.id));
  return f.assets.filter((a) => a.i && a.t === 'Prop' && !placed.has(a.id) && (a.how || '').trim());
}
