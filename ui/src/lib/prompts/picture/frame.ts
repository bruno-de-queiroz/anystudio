import { cameraWords, dot, kindOf, list, sizeSay, tallOf, upFirst, wearing, withNote } from '../shared';
import { blockedText } from './blocked';
import { sideOf } from './camera';
import type { FaceRef, FrameInput, ImageRef, LikeSource, Model, PictureSource, SourceView } from './types';

export type FrameMode = 'one' | 'apart' | 'grid' | 'main';

export interface FrameText {
  text: string;
  images: { i: ImageRef; n: string }[];
}

export const MODE_OF_MODEL: Record<Model, FrameMode> = { qwen: 'one', klein: 'apart', pimage: 'grid' };

const VIEW_KINDS = ['Character', 'Background', 'Prop'];
const PICTURE_KINDS = ['Character', 'Background', 'Prop', 'Light', 'Style'];
const KEEP = 'same face, hair and clothes';
const MAX_VIEWS = 4;
const MAX_GRID = 9;
const MAX_FACES = 6;

const LOOKS: Record<'back' | 'side' | 'front' | 'face', RegExp> = {
  back: /\b(back|behind|rear)\b/i,
  side: /\b(side|profile|left|right)\b/i,
  front: /\bfront\b/i,
  face: /\b(face|head|portrait|close-?up)\b/i,
};

export function viewsOf(a: PictureSource): SourceView[] {
  const sheet = a.vs.length ? (a.sheet ? 'the prop sheet' : a.t === 'Character' && !a.one ? 'the character sheet' : '') : '';
  const main: SourceView = { i: a.i, n: a.vn || sheet };
  return [main, ...(VIEW_KINDS.includes(a.t) ? a.vs : [])].slice(0, MAX_VIEWS);
}

const manyViews = (a: PictureSource): SourceView[] => (a.vs.length ? viewsOf(a) : []);

function fitView(f: FrameInput, a: PictureSource): SourceView & { side: string } {
  const views = viewsOf(a).filter((v) => !v.multi);
  const side = sideOf(f, a.n, f.turns[a.id]);
  const near = /close-up/.test(cameraWords(f.cam, f.aspect));
  const order = side === 'front' ? (near ? ['face', 'front'] : ['front']) : [side];
  for (const w of order as (keyof typeof LOOKS)[]) {
    const v = views.find((x) => LOOKS[w].test(x.n || ''));
    if (v) return { ...v, side };
  }
  return { ...views[0]!, side: '' };
}

export const noteOf = (a: PictureSource): string => (a.how || '').trim();

const sizeNote = (a: PictureSource): string => {
  const size = (a.t === 'Character' || a.t === 'Prop') && sizeSay(a);
  return size ? ` ${a.n} ${size}.` : '';
};

export const thing = (a: PictureSource, shown: string): string =>
  a.sheet
    ? `the one object that the prop sheet ${shown} shows from several sides and in its other forms (take the side and form that fit here, and show it one time)`
    : `the thing in ${shown}`;

export const likeImage = (model: Model, g: LikeSource): string => (model === 'pimage' ? '@paint:' + g.img : g.img);

export function likeSay(model: Model, g: LikeSource, shown: string): string {
  const text =
    model === 'pimage'
      ? `Match the light, the colours and the materials of the samples in ${shown}, which are no place and no picture to copy.`
      : `${shown} is another frame of the same film. The place, its things, the light, the colours and the style match it, and who is in both looks the same, with the same hair and clothes. Its camera, its framing, its poses and people who are not named here are not copied.`;
  return withNote(text, g.how ?? '');
}

class FrameWords {
  readonly images: { i: ImageRef; n: string }[] = [];
  readonly out: string[] = [];
  grid = false;
  readonly over: boolean;

  constructor(
    readonly f: FrameInput,
    readonly mode: FrameMode,
    readonly sets: boolean,
  ) {
    this.over = !!f.blocked && (mode === 'main' || !f.free);
  }

  pic(i: ImageRef, n: string): string {
    this.images.push({ i, n });
    return `<image${this.images.length}>`;
  }

  put(a: PictureSource, text: string): void {
    const note = noteOf(a);
    this.out.push(withNote(text, note) + (this.mode === 'main' ? '' : sizeNote(a)));
  }

  each(a: PictureSource, views: SourceView[]): string {
    const tags = views.map((v) => this.pic(v.i, a.n + (v.n ? ', ' + v.n : '')));
    return list(views.map((v, i) => `${tags[i]} (${v.n || (i ? 'another view' : 'the main view')})`));
  }

  person(a: PictureSource): void {
    const views = this.mode === 'main' ? [] : manyViews(a);
    const fit = this.mode === 'one' && views.length ? fitView(this.f, a) : null;
    const words = this.f.wardrobe === 'words' && !!a.wear;
    const kept = words ? 'same face and hair' : KEEP;
    const clothes = words ? `, ${wearing(a.wear)}` : '';
    if (fit && fit.i !== a.i) {
      const shown = this.pic(fit.i, a.n + ', ' + fit.n);
      const tail =
        fit.side === 'back'
          ? ', seen from behind: same hair and clothes.'
          : fit.side === 'side'
            ? ', seen from the side: same face, hair and clothes.'
            : `: ${kept}.`;
      this.put(a, `${a.n} is the person in the picture ${shown}${clothes}${tail}`);
    } else if (views.length && this.mode === 'apart') {
      this.put(a, `${a.n} is the person in ${this.each(a, views)}: ${KEEP}.`);
    } else if (views.length && this.mode === 'grid') {
      this.grid = true;
      const tag = this.pic({ grid: views.map((x) => x.i) }, `${a.n}, ${views.length} views in one grid`);
      const numbered = views.map((x, i) => `number ${i + 1} is ${x.n || (i ? 'another view' : 'the main view')}`).join(', ');
      this.put(a, `${a.n} is the one person in the reference sheet ${tag}: ${numbered}. ${upFirst(KEEP)}.`);
    } else if (this.mode === 'one' && !a.one) {
      this.put(a, `${a.n} is the person in the picture ${this.pic(`@one:${a.id}`, a.n)}${clothes}: ${kept}.`);
    } else {
      this.put(a, `${a.n} is the person in the ${a.one ? 'picture' : 'character sheet'} ${this.pic(a.i, a.n)}${clothes}: ${kept}.`);
    }
  }

  background(a: PictureSource): void {
    const views = this.sets ? manyViews(a) : [];
    const shown = views.length ? this.each(a, views) : this.pic(a.i, a.n);
    const looks = `The place looks like the one in ${shown}: take only its materials, colours and kind of windows from there, not its camera, its layout or any person or figure in it.`;
    this.put(a, this.over && this.mode !== 'main' ? looks : `The place is the one in ${shown}.`);
  }

  prop(a: PictureSource): void {
    const views = this.sets ? manyViews(a) : [];
    if (views.length) {
      this.put(a, `${a.n}: as in ${this.each(a, views)}.`);
      return;
    }
    const shown = this.pic(a.i, a.n);
    this.put(a, `${a.n}: ${a.sheet ? thing(a, shown) : `as in ${shown}`}.`);
  }

  style(a: PictureSource): void {
    this.put(
      a,
      this.over
        ? `Paint with the brushwork and colours of the paint samples ${this.pic('@paint:' + a.i, a.n + ', as paint samples')}. They are samples, not a place.`
        : `Use only the painting style of ${this.pic(a.i, a.n)}, not its people, place or camera.`,
    );
  }

  light(a: PictureSource): void {
    this.put(a, `Light the scene like ${this.pic(a.i, a.n)}.`);
  }

  like(g: LikeSource): void {
    this.out.push(likeSay(this.f.model, g, this.pic(likeImage(this.f.model, g), `Frame ${g.number}`)));
  }
}

function wordsOf(f: FrameInput): string[] {
  const a = f.art;
  const p = f.photo;
  return [dot(a.feature), dot(a.dressing), dot(a.wardrobe), dot(p.light), dot(p.temp), dot(a.style), dot(a.palette)];
}

function aboveAll(pics: PictureSource[]): string {
  const notes = pics.filter((a) => noteOf(a)).map((a) => `${a.n}: ${dot(noteOf(a))}`);
  return notes.length ? `Above all, and before anything else in this text: ${notes.join(' ')}` : '';
}

export function frameText(f: FrameInput, mode: FrameMode, sets: boolean): FrameText {
  const w = new FrameWords(f, mode, sets);
  const camera = f.free && mode !== 'main' ? '' : `Camera: ${f.cam.lens} mm, ${cameraWords(f.cam, f.aspect)}.`;
  if (w.over) w.out.push(blockedText(w));
  w.out.push(dot(f.ask || ''), camera);
  const pics = f.assets.filter((a) => a.i && PICTURE_KINDS.includes(a.t));
  const by = (t: string) => pics.filter((a) => a.t === t);
  by('Character').forEach((a) => w.person(a));
  if (w.grid) w.out.push('The reference sheets are only for reference: do not show their numbers, borders or panels.');
  by('Background').forEach((a) => w.background(a));
  by('Prop').forEach((a) => w.prop(a));
  by('Style').forEach((a) => w.style(a));
  by('Light').forEach((a) => w.light(a));
  f.likes.forEach((g) => w.like(g));
  w.out.push(
    ...wordsOf(f),
    mode === 'main' ? '' : aboveAll(pics),
    `One single full-frame picture${f.ownCharacters.length === 1 ? ', one person' : ''}.`,
  );
  return { text: w.out.filter(Boolean).join(' '), images: w.images };
}

export function faceRefs(f: FrameInput): FaceRef[] {
  if (f.noFaces) return [];
  return f.faces.slice(0, MAX_FACES).map((a) => ({
    name: a.n,
    what: kindOf(a, tallOf(a)).replace(/^an? /, ''),
    image: a.vs.find((v) => v.multi === 'face')?.i || a.i,
  }));
}

const modeOf = (f: FrameInput): FrameMode => (f.blocked && !f.free ? 'one' : MODE_OF_MODEL[f.model]);

export function framePicture(f: FrameInput, mode: FrameMode = modeOf(f)): FrameText {
  const first = frameText(f, mode, mode !== 'main' && mode !== 'one');
  if (mode === 'grid' && first.images.length > MAX_GRID) return frameText(f, mode, false);
  return first;
}
