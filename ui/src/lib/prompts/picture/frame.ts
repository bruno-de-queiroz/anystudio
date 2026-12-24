/* The text and the references of a frame's picture: the people, places, props, styles and light the
   frame uses, numbered in the order the prompt names them. Same wording and order as the app had. */
import { cameraWords, dot, kindOf, list, sizeSay, tallOf, upFirst, wearing, withNote } from '../shared';
import { blockedText } from './blocked';
import { sideOf } from './camera';
import type { FaceRef, FrameInput, ImageRef, LikeSource, Model, PictureSource, SourceView } from './types';

/** How the references are shown: one picture of each person, apart, in grids, or the main ones only (for the signature). */
export type FrameMode = 'one' | 'apart' | 'grid' | 'main';

export interface FrameText {
  text: string;
  images: { i: ImageRef; n: string }[];
}

/** Which mode each model takes, as tested: see docs/PICTURE.md. */
export const MODE_OF_MODEL: Record<Model, FrameMode> = { qwen: 'one', klein: 'apart', pimage: 'grid' };

const VIEW_KINDS = ['Character', 'Background', 'Prop'];
const PICTURE_KINDS = ['Character', 'Background', 'Prop', 'Light', 'Style'];
const KEEP = 'same face, hair and clothes';
/** Most views of one asset that a prompt names. */
const MAX_VIEWS = 4;
/** A grid holds this many pictures; more than that, the prompt falls back to the list. */
const MAX_GRID = 9;
const MAX_FACES = 6;

const LOOKS: Record<'back' | 'side' | 'front' | 'face', RegExp> = {
  back: /\b(back|behind|rear)\b/i,
  side: /\b(side|profile|left|right)\b/i,
  front: /\bfront\b/i,
  face: /\b(face|head|portrait|close-?up)\b/i,
};

/** The views of an asset that a frame can name: its main one first. A plain place or prop has none. */
export function viewsOf(a: PictureSource): SourceView[] {
  const sheet = a.vs.length ? (a.sheet ? 'the prop sheet' : a.t === 'Character' && !a.one ? 'the character sheet' : '') : '';
  const main: SourceView = { i: a.i, n: a.vn || sheet };
  return [main, ...(VIEW_KINDS.includes(a.t) ? a.vs : [])].slice(0, MAX_VIEWS);
}

/** The views to name, only when the asset has more than its main one. */
const manyViews = (a: PictureSource): SourceView[] => (a.vs.length ? viewsOf(a) : []);

/** The view that fits this frame's camera, by its label. Without a match, the main picture. */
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

/** What a frame's own note says about an asset, without the spaces around it. */
export const noteOf = (a: PictureSource): string => (a.how || '').trim();

/** The real size of a person or a thing, after its name, for the frames that show it. */
const sizeNote = (a: PictureSource): string => {
  const size = (a.t === 'Character' || a.t === 'Prop') && sizeSay(a);
  return size ? ` ${a.n} ${size}.` : '';
};

/** A prop as one thing: a prop sheet shows it from several sides, so the model has to pick one. */
export const thing = (a: PictureSource, shown: string): string =>
  a.sheet
    ? `the one object that the prop sheet ${shown} shows from several sides and in its other forms (take the side and form that fit here, and show it one time)`
    : `the thing in ${shown}`;

/** MiniMax H3 copies a whole frame that it gets, so it gets one cut up, for the light and the colours. */
export const likeImage = (model: Model, g: LikeSource): string => (model === 'pimage' ? '@paint:' + g.img : g.img);

/** The sentence about another frame that this one should match, with what the user wrote about it. */
export function likeSay(model: Model, g: LikeSource, shown: string): string {
  const text =
    model === 'pimage'
      ? `Match the light, the colours and the materials of the samples in ${shown}, which are no place and no picture to copy.`
      : `${shown} is another frame of the same film. The place, its things, the light, the colours and the style match it, and who is in both looks the same, with the same hair and clothes. Its camera, its framing, its poses and people who are not named here are not copied.`;
  return withNote(text, g.how ?? '');
}

/** Writes the sentences of one frame, and numbers its pictures as it goes. */
class FrameWords {
  readonly images: { i: ImageRef; n: string }[] = [];
  readonly out: string[] = [];
  grid = false;
  /** Painted over a blocked room. */
  readonly over: boolean;

  constructor(
    readonly f: FrameInput,
    readonly mode: FrameMode,
    readonly sets: boolean,
  ) {
    this.over = !!f.blocked && (mode === 'main' || !f.free);
  }

  /** Adds one reference picture and gives the tag that names it in the text. */
  pic(i: ImageRef, n: string): string {
    this.images.push({ i, n });
    return `<image${this.images.length}>`;
  }

  /** One sentence about an asset, with its note and its size. */
  put(a: PictureSource, text: string): void {
    const note = noteOf(a);
    this.out.push(withNote(text, note) + (this.mode === 'main' ? '' : sizeNote(a)));
  }

  /** Names the views of an asset, in order, as "<image1> (the main view) and <image2> (...)". */
  each(a: PictureSource, views: SourceView[]): string {
    const tags = views.map((v) => this.pic(v.i, a.n + (v.n ? ', ' + v.n : '')));
    return list(views.map((v, i) => `${tags[i]} (${v.n || (i ? 'another view' : 'the main view')})`));
  }

  /** The people: one picture each, or the views of each in the mode the model takes. */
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

  /** The frames this one should match. Their picture is sent. */
  like(g: LikeSource): void {
    this.out.push(likeSay(this.f.model, g, this.pic(likeImage(this.f.model, g), `Frame ${g.number}`)));
  }
}

/** The film's words for the look and the light, when the frame has them. */
function wordsOf(f: FrameInput): string[] {
  const a = f.art;
  const p = f.photo;
  return [dot(a.feature), dot(a.dressing), dot(a.wardrobe), dot(p.light), dot(p.temp), dot(a.style), dot(a.palette)];
}

/** The closing sentences: the notes the user wrote, which come before everything else. */
function aboveAll(pics: PictureSource[]): string {
  const notes = pics.filter((a) => noteOf(a)).map((a) => `${a.n}: ${dot(noteOf(a))}`);
  return notes.length ? `Above all, and before anything else in this text: ${notes.join(' ')}` : '';
}

/** The picture text of a frame, in one mode. Same wording and order as the app had. */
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

/** The faces that are painted again from their own picture: at most six characters, in the film's order. */
export function faceRefs(f: FrameInput): FaceRef[] {
  if (f.noFaces) return [];
  return f.faces.slice(0, MAX_FACES).map((a) => ({
    name: a.n,
    what: kindOf(a, tallOf(a)).replace(/^an? /, ''),
    image: a.vs.find((v) => v.multi === 'face')?.i || a.i,
  }));
}

/** Over a blocked room one fitting view was as good for every model, and faster. */
const modeOf = (f: FrameInput): FrameMode => (f.blocked && !f.free ? 'one' : MODE_OF_MODEL[f.model]);

/** The picture of a frame as the model gets it: the mode of the model, and a grid only when it fits. */
export function framePicture(f: FrameInput, mode: FrameMode = modeOf(f)): FrameText {
  const first = frameText(f, mode, mode !== 'main' && mode !== 'one');
  if (mode === 'grid' && first.images.length > MAX_GRID) return frameText(f, mode, false);
  return first;
}
