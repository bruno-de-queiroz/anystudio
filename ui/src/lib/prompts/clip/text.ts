/* The sentences of a clip's text about its pictures, sounds and notes. The clip's text itself is in request.ts. */
import type { Asset } from '../../../model';
import { dot, sizeSay, upFirst, withNote, type Sized } from './common';
import { frameHas, viewNameOf, type Entry, type NamedFile, type Picture } from './sources';
import type { Clip, ClipFrame, ClipProject, Ctx } from './types';

/** What the text of one clip is made from. */
export interface TextCtx {
  p: ClipProject;
  clip: Clip;
  /** The pictures and sounds that the clip sends, each asset once. */
  used: Entry[];
  ctx: Ctx;
}

/** The note a frame has about an asset: its own words, else the asset's own how-to-use. */
export function frameNote(f: ClipFrame, asset: Asset): string {
  const own = f.links.find((l) => l.a === asset.id)?.how;
  return (f.how?.[asset.id] || own || asset.how || '').trim();
}

/** The note as the text uses it. A mixed asset also says which view the frame means. */
export function noteFor(c: TextCtx, f: ClipFrame, e: Entry): string {
  const view = e.mixed ? `as in the view "${viewNameOf(c.p, f, e.asset)}"` : '';
  return [frameNote(f, e.asset), view].filter(Boolean).join('. ');
}

/** The note that all the frames of the clip with this asset share, or nothing when they differ. */
export function sharedNote(c: TextCtx, e: Entry): string {
  const notes = [...new Set(c.clip.filter((f) => frameHas(c.p, f, e.asset.id)).map((f) => noteFor(c, f, e)))];
  return notes.length === 1 ? notes[0]! : '';
}

/** The words that tell one frame what an asset means in it, when its note differs from the others. */
export function tellFrame(c: TextCtx, f: ClipFrame): string {
  return c.used
    .filter((e) => frameHas(c.p, f, e.asset.id) && noteFor(c, f, e) && !sharedNote(c, e))
    .map((e) => `${e.asset.n}: ${dot(noteFor(c, f, e))}`)
    .join(' ');
}

/** Ends the sentence of an asset: the note of all frames, or the asset's own definition. */
export const butFor = (c: TextCtx, e: Entry): string =>
  sharedNote(c, e) ? ', except where its definition says otherwise.' : '.';

/** The real size of a person or a prop, from the state in use, and the asset when the state has none. */
export function sizedOf(e: Entry): Sized {
  return { tall: e.state.tall ?? e.asset.tall, wide: e.state.wide ?? e.asset.wide, kg: e.state.kg ?? e.asset.kg };
}

/** The size sentence of a person or a prop, when sizes are sent. */
export function realSay(c: TextCtx, e: Entry): string {
  const say = sizeSay(sizedOf(e));
  const sized = c.ctx.sizes && (e.asset.t === 'Character' || e.asset.t === 'Prop') && say;
  return sized ? ` ${e.asset.n} ${say}.` : '';
}

/** "number 2 is Mara" or "number 3 another view": one view of a numbered grid. */
const numberText = (x: { at: number; n: string }): string => `number ${x.at}${x.n ? ` ${x.n}` : ' another view'}`;

/** The same thing for a grid, given as the names of its views. */
const keeps = (e: Entry): string =>
  e.mixed ? 'same face and hair, with the clothes of the view named for each moment' : 'same face, hair and clothes';

/** A picture on its own: the person, the place or the thing it shows. */
function singleText(e: Entry, P: string): string {
  const name = e.asset.n;
  if (e.asset.t === 'Character') return `${name}, the person in ${P}, a character sheet: same face, hair and clothes.`;
  if (e.asset.t === 'Background') return `The place shown in ${P}.`;
  return `${name}, shown in ${P}.`;
}

/** One asset in a numbered grid, with the views named by their numbers. */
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

/** The sentence of a subject, when the picture is in a grid or on its own. */
function subjectText(e: Entry, P: string, grid: boolean, v: (NamedFile & { at: number })[]): string {
  if (!grid) return singleText(e, P);
  const views = v.length > 1 ? v : [{ ...v[0]!, n: ' ' }];
  return gridText(e, P, views).replace(/ {2,}/g, ' ').replace(' ,', ',');
}

const appears = (t: Asset['t']): string =>
  t === 'Character' ? 'identity, hair and clothes' : t === 'Background' ? 'layout and light' : 'shape and colour';

/** The subjects, the other pictures, the videos and the sounds: what the reference text says about each. */
export interface RefParts {
  img: Picture[];
  snd: Entry[];
  videos: ClipFrame[];
  /** Where each video is in the clip: from and to, in seconds, as text. */
  at: Record<number, [string, string]>;
  keyCount: number;
}

/** The reference text of a clip with pictures, sounds or previews. */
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
