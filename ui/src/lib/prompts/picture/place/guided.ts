import { dot } from '../../shared';
import { likeImage, likeSay, noteOf, thing, type FrameText } from '../frame';
import type { FrameInput, ImageRef } from '../types';
import { castOf, covered, headImage, noted } from './common';
import type { SceneFacts } from './facts';

/** The place with everybody and everything in it is the picture to finish. Only what it cannot show is said: the look on a face. */
export function castText(f: FrameInput, facts: SceneFacts): FrameText {
  const cast = castOf(f, facts);
  const images: FrameText['images'] = [];
  const pic = (i: ImageRef, n: string): string => {
    images.push({ i, n });
    return `<image${images.length}>`;
  };
  const shown = pic('@cast', 'The place, with everybody in their pose');
  const people = cast.people.length > 0;
  const text = [
    people && `Turn the paper cut-outs of people in ${shown} into natural, living people, in the style of ${shown}, with real hands and fingers. Keep their exact pose, place, size, hair and clothes.`,
    ...cast.people.map((p) =>
      [p.face && `The one with the face of ${pic(headImage(p), `The face of ${p.a.n}`)}: ${dot(p.a.mood || 'the same look as in that picture')}`, dot(noteOf(p.a)), covered(p)].filter(Boolean).join(' '),
    ),
    ...cast.things.map(
      ({ a }) =>
        `Make the ${a.n} in ${shown} really be there: exactly its place, size, shape and colours, with its own light and shadow and no pale rim or patch around it, in the style of ${shown}. ${dot(noteOf(a))}`,
    ),
    ...noted(f, cast).map((a) => `There is ${a.n}, ${thing(a, pic(a.i, a.n))}, one time, in its real size. ${dot(noteOf(a))}`),
    ...f.assets.filter((a) => a.i && a.t === 'Light').map((a) => `Light the scene like ${pic(a.i, a.n)}.`),
    ...f.likes.map((g) => likeSay(f.model, g, pic(likeImage(f.model, g), `Frame ${g.number}`))),
    `Keep everything else in ${shown}.`,
  ];
  return { images, text: text.filter(Boolean).join(' ') };
}
