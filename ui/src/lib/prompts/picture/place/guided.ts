import { dot, withNote } from '../../shared';
import { likeImage, likeSay, noteOf, thing, type FrameText } from '../frame';
import type { FrameInput, ImageRef, LikeSource } from '../types';
import { noted, type Cast } from './common';

const beThere = ({ a }: Cast['things'][number], shown: string): string =>
  `Make the ${a.n} in ${shown} really be there: exactly its place, size, shape and colours, with its own light and shadow and no pale rim or patch around it, in the style of ${shown}. ${dot(noteOf(a))}`.trim();

/** Things in front of a person are painted after the people. */
export function frontText(cast: Cast): string {
  const front = cast.things.filter((x) => x.front);
  if (!front.length) return '';
  const each = front.map((x) => [beThere(x, '<image1>'), x.held && `The person holds the ${x.a.n}, with the fingers closed around its handle or edge.`].filter(Boolean).join(' '));
  return [...each, 'Keep everything else in <image1>.'].join(' ');
}

/** Of a frame with people, only its empty place is shown: words alone do not keep them out. */
const sameThere = (g: LikeSource, shown: string): string =>
  withNote(`${shown} is the same place from the camera of another frame. The place, its things, the light, the colours and the style match it.${g.light ? ` The light there: ${dot(g.light)}` : ''} Its camera and its framing are not copied.`, g.how ?? '');

export type Pic = (i: ImageRef, n: string) => string;

/** What a frame says of its place, beside the things and people that are painted into it. around: a panorama shows it, in the colours of the film. */
export function lookOf(f: FrameInput, shown: string, pic: Pic, around = false): string[] {
  const { feature, dressing } = f.art;
  const palette = around ? f.art.ownPalette : f.art.palette;
  const light = [f.photo.light, f.photo.temp].map(dot).filter(Boolean).join(' ');
  const of = (t: string) => f.assets.filter((a) => a.i && a.t === t);
  return [
    !around && light && `Relight ${shown}: ${light} The shadows, and the colours that come from the light, change with it.`,
    ...of('Light').map((a) => withNote(`Light the scene like ${pic(a.i, a.n)}.`, noteOf(a))),
    ...of('Style').map((a) => withNote(`Use only the painting style of ${pic(a.i, a.n)}, not its people, place or camera.`, noteOf(a))),
    ...f.likes.map((g) => (g.place ? sameThere(g, pic(g.place, `The place of frame ${g.number}`)) : likeSay(f.model, g, pic(likeImage(f.model, g), `Frame ${g.number}`)))),
    palette && `The colours: ${dot(palette)}`,
    dressing && `This is there too: ${dot(dressing)}`,
    feature && `This is featured: ${dot(feature)}`,
    ...[...of('Background').map((a) => ({ n: 'place', how: noteOf(a) })), ...f.standing].map(({ n, how }) => how.trim() && `The ${n}: ${dot(how)}`),
  ].filter((x): x is string => !!x);
}

/** The place with every thing in it is the picture to finish, before the people are painted into it. Empty when nothing is said of it and no thing is in the picture.
    whole: it changes everywhere, not only where the things are. */
export function placeText(f: FrameInput, cast: Cast): FrameText & { whole: boolean } {
  const behind = cast.things.filter((x) => !x.front);
  const images: FrameText['images'] = [];
  const pic: Pic = (i, n) => {
    images.push({ i, n });
    return `<image${images.length}>`;
  };
  const shown = pic(behind.length ? '@cast' : '@stage', behind.length ? 'The place, with every thing where it belongs' : 'The place');
  const things = [
    ...behind.map((x) => beThere(x, shown)),
    ...noted(f, cast).map((a) => `There is ${a.n}, ${thing(a, pic(a.i, a.n))}, one time, in its real size. ${dot(noteOf(a))}`),
  ];
  const look = lookOf(f, shown, pic);
  const whole = look.length > 0;
  if (!things.length && !whole) return { images: [], text: '', whole };
  const end = whole
    ? `The camera, the place and every thing in ${shown} stay exactly where they are. Nobody is added. One single full-frame picture, no text.`
    : `Keep everything else in ${shown}.`;
  return { images, text: [...things, ...look, end].join(' '), whole };
}
