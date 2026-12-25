import { dot } from '../../shared';
import { isDrawn } from '../lifelike';
import type { FrameInput, PictureSource } from '../types';
import { COVERED } from '../clothes';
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
  const people = withAsset(facts.people).sort((a, b) => a.centreX - b.centreX);
  const things = withAsset(facts.things).sort((a, b) => Number(a.tiny) - Number(b.tiny));
  return { people, things };
}

const sideSeen = (p: PersonFacts): string => `${p.turnDeg < 55 ? 0 : p.turnDeg < 115 ? 1 : 2}${p.looks === 'left' ? 'l' : 'r'}:${p.id}`;

export const onePersonImage = (p: Cast['people'][number]): string => (p.a.one ? p.a.i : '@one' + sideSeen(p));

export const headImage = (p: PersonFacts): string => '@head' + sideSeen(p);

/** Props that nobody put in the view come in only with a note that says how they are used. */
export function noted(f: FrameInput, cast: Cast): PictureSource[] {
  const placed = new Set(cast.things.map((x) => x.id));
  return f.assets.filter((a) => a.i && a.t === 'Prop' && !placed.has(a.id) && (a.how || '').trim());
}

export const covered = (p: PersonFacts): string => (p.child && p.liftsClothes ? COVERED : '');

export const placeWords = (f: FrameInput): string[] => [dot(f.art.style), dot(f.photo.light), dot(f.art.wardrobe)];

export const drawnFilm = (f: FrameInput): boolean => isDrawn(f.art.style, f.assets.some((a) => a.t === 'Style'));
