import { dot } from '../../shared';
import { likeImage, likeSay, noteOf, thing, type FrameText } from '../frame';
import type { FrameInput, ImageRef } from '../types';
import { noted, type Cast } from './common';

/** The place with every thing in it is the picture to finish. Empty when no thing is in the picture. */
export function thingsText(f: FrameInput, cast: Cast): FrameText {
  const loose = noted(f, cast);
  if (!cast.things.length && !loose.length) return { images: [], text: '' };
  const images: FrameText['images'] = [];
  const pic = (i: ImageRef, n: string): string => {
    images.push({ i, n });
    return `<image${images.length}>`;
  };
  const shown = pic(cast.things.length ? '@cast' : '@stage', cast.things.length ? 'The place, with every thing where it belongs' : 'The place');
  const text = [
    ...cast.things.map(
      ({ a }) =>
        `Make the ${a.n} in ${shown} really be there: exactly its place, size, shape and colours, with its own light and shadow and no pale rim or patch around it, in the style of ${shown}. ${dot(noteOf(a))}`,
    ),
    ...loose.map((a) => `There is ${a.n}, ${thing(a, pic(a.i, a.n))}, one time, in its real size. ${dot(noteOf(a))}`),
    ...f.assets.filter((a) => a.i && a.t === 'Light').map((a) => `Light the scene like ${pic(a.i, a.n)}.`),
    ...f.likes.map((g) => likeSay(f.model, g, pic(likeImage(f.model, g), `Frame ${g.number}`))),
    `Keep everything else in ${shown}.`,
  ];
  return { images, text: text.filter(Boolean).join(' ') };
}
