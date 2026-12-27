import type { Asset } from '../../../model';
import { dot, liesFlat, sizeSay, upFirst, withNote, type Sized } from './common';
import { frameHas, viewNameOf, type Entry, type NamedFile, type Picture } from './sources';
import type { Clip, ClipFrame, ClipProject, Ctx } from './types';

export interface TextCtx {
  p: ClipProject;
  clip: Clip;
  used: Entry[];
  ctx: Ctx;
}

export function frameNote(f: ClipFrame, asset: Asset): string {
  const own = f.links.find((l) => l.a === asset.id)?.how;
  return (f.how?.[asset.id] || own || asset.how || '').trim();
}

export function noteFor(c: TextCtx, f: ClipFrame, e: Entry): string {
  const view = e.mixed ? `as in the view "${viewNameOf(c.p, f, e.asset)}"` : '';
  return [frameNote(f, e.asset), view].filter(Boolean).join('. ');
}

export function sharedNote(c: TextCtx, e: Entry): string {
  const notes = [...new Set(c.clip.filter((f) => frameHas(c.p, f, e.asset.id)).map((f) => noteFor(c, f, e)))];
  return notes.length === 1 ? notes[0]! : '';
}

export function tellFrame(c: TextCtx, f: ClipFrame): string {
  return c.used
    .filter((e) => frameHas(c.p, f, e.asset.id) && noteFor(c, f, e) && !sharedNote(c, e))
    .map((e) => `${e.asset.n}: ${dot(noteFor(c, f, e))}`)
    .join(' ');
}

export const butFor = (c: TextCtx, e: Entry): string =>
  sharedNote(c, e) ? ', except where its definition says otherwise.' : '.';

export function sizedOf(e: Entry): Sized {
  return { tall: e.state.tall ?? e.asset.tall, wide: e.state.wide ?? e.asset.wide, kg: e.state.kg ?? e.asset.kg };
}

export function realSay(c: TextCtx, e: Entry): string {
  const say = sizeSay(sizedOf(e));
  const sized = c.ctx.sizes && (e.asset.t === 'Character' || (e.asset.t === 'Prop' && !liesFlat(e.asset.n))) && say;
  return sized ? ` ${e.asset.n} ${say}.` : '';
}

const numberText = (x: { at: number; n: string }): string => `number ${x.at}${x.n ? ` ${x.n}` : ' another view'}`;

const keeps = (e: Entry): string =>
  e.mixed ? 'same face and hair, with the clothes of the view named for each moment' : 'same face, hair and clothes';

function singleText(e: Entry, P: string): string {
  const name = e.asset.n;
  if (e.asset.t === 'Character') return `${name}, the person in ${P}, a character sheet: same face, hair and clothes.`;
  if (e.asset.t === 'Background') return `The place shown in ${P}.`;
  return `${name}, shown in ${P}.`;
}

function gridText(e: Entry, P: string, v: (NamedFile & { at: number })[]): string {
  const name = e.asset.n;
  const numbered = (xs: (NamedFile & { at: number })[]) => xs.map(numberText).join(', ');
  if (e.asset.t === 'Character') {
    const names = v.map((x) => ({ ...x, n: x.n && `is ${x.n}` }));
    return `${name}, the one person in ${P}, a reference sheet: ${names.map(numberText).join(', ')}. ${upFirst(keeps(e))}.`;
  }
  if (e.asset.t === 'Background') return `The place, ${numbered(v)} in ${P}, a reference sheet.`;
  return `${name}, ${numbered(v)} in ${P}, a reference sheet.`;
}

function subjectText(e: Entry, P: string, grid: boolean, v: (NamedFile & { at: number })[]): string {
  if (!grid) return singleText(e, P);
  const views = v.length > 1 ? v : [{ ...v[0]!, n: ' ' }];
  return gridText(e, P, views).replace(/ {2,}/g, ' ').replace(' ,', ',');
}

const appears = (t: Asset['t']): string =>
  t === 'Character' ? 'identity, hair and clothes' : t === 'Background' ? 'layout and light' : 'shape and colour';

export interface RefParts {
  img: Picture[];
  snd: Entry[];
  videos: ClipFrame[];
  at: Record<number, [string, string]>;
  keyCount: number;
}

export function refDefinitions(c: TextCtx, parts: RefParts): { def: string[]; ret: string[] } {
  const def: string[] = [];
  const ret: string[] = [];
  let s = 0;
  parts.img.forEach((pic, i) => {
    const P = `<Picture ${i + 1}>`;
    pic.L.forEach(({ a, v }) => {
      const t = a.asset.t;
      if (t === 'Character' || t === 'Background' || t === 'Prop') {
        s++;
        const text = subjectText(a, P, pic.f.length > 1, v);
        def.push(`<Subject ${s}> ${withNote(text, sharedNote(c, a))}${realSay(c, a)}`);
        ret.push(`<Subject ${s}> (appears in [Shot 1]): fully_preserved - ${appears(t)}${butFor(c, a)}`);
      } else {
        const light = t === 'Light';
        def.push(withNote(`${P} ${light ? 'The light only' : 'The visual style only'}, not its people, place or camera.`, sharedNote(c, a)));
        ret.push(`${P}: attribute_transfer - ${light ? 'light' : 'visual style'}.`);
      }
    });
  });
  parts.videos.forEach((_, i) => {
    const [from, to] = parts.at[i + 1]!;
    def.push(`<Video ${i + 1}> The approved preview of the target video from ${from} to ${to} seconds.`);
    ret.push(`<Video ${i + 1}>: fully_preserved - from ${from} to ${to} seconds the same action, timing, camera movement, framing and place.`);
  });
  parts.snd.forEach((a, i) => {
    def.push(withNote(`<Audio ${i + 1}> ${a.asset.n}.`, sharedNote(c, a)).replace(', except where this note says otherwise:', '.'));
    ret.push(`<Audio ${i + 1}>: reference - its sound.`);
  });
  return { def, ret };
}
