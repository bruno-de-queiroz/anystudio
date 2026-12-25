import { dot, list } from '../../shared';
import { likeImage, likeSay, moodOf, noteOf, thing, type FrameText } from '../frame';
import type { FrameInput, ImageRef } from '../types';
import { castOf, covered, drawnFilm, noted, onePersonImage, placeWords, type Cast } from './common';
import type { SceneFacts } from './facts';

type Pic = (i: ImageRef, n: string) => string;

const personLine = (p: Cast['people'][number], shown: string): string =>
  [
    `${p.a.n} is the person from ${shown}, in exactly the same clothes and shoes.`,
    dot(noteOf(p.a)),
    covered(p),
  ]
    .filter(Boolean)
    .join(' ');

function thingLines(f: FrameInput, cast: Cast, pic: Pic): string[] {
  return [
    ...cast.things.map(({ a }) => `There is ${a.n}, ${thing(a, pic(a.i, a.n))}, one time, exactly where the map shows it. ${dot(noteOf(a))}`.trim()),
    ...noted(f, cast).map((a) => `There is ${a.n}, ${thing(a, pic(a.i, a.n))}, one time, in its real size. ${dot(noteOf(a))}`),
  ];
}

function lookLines(f: FrameInput, pic: Pic): string[] {
  const styles = f.assets.flatMap((a) => {
    if (!a.i) return [];
    if (a.t === 'Style') return [`Paint with the brushwork and colours of the paint samples ${pic('@paint:' + a.i, a.n + ', as paint samples')}. They are samples, not a place.`];
    return a.t === 'Light' ? [`Light the scene like ${pic(a.i, a.n)}.`] : [];
  });
  return [...styles, ...f.likes.map((g) => likeSay(f.model, g, pic(likeImage(f.model, g), `Frame ${g.number}`)))];
}

export function guidedText(f: FrameInput, facts: SceneFacts, asRef: boolean): FrameText {
  const cast = castOf(f, facts);
  const n = cast.people.length;
  const images: FrameText['images'] = [];
  const pic: Pic = (i, t) => {
    images.push({ i, n: t });
    return `<image${images.length}>`;
  };
  const kind = drawnFilm(f) ? 'picture' : 'photo';
  const names = cast.people.map((p) => p.a.n);
  const count = n > 1 ? `exactly ${n} people` : n ? 'exactly one person' : 'nobody';
  const out = [
    `A ${kind} of ${asRef ? `the place in ${pic('@stage', 'The place')}` : 'a real place'} with ${count} in it.${asRef ? ' The camera, the place and every thing in it stay exactly as they are.' : ''}`,
    ...cast.people.map((p) => personLine(p, pic(onePersonImage(p), p.a.n))),
    ...thingLines(f, cast, pic),
    ...lookLines(f, pic),
  ];
  const map = pic('@map', 'The map: who and what is where');
  const swap = n ? `Replace the blurred ${n > 1 ? 'people' : 'person'} in ${map} with ${list(names)}, and keep the place, size and pose of ${n > 1 ? 'each' : 'the body'}.` : `${map} shows where the things are, in the same framing.`;
  out.push(
    `${swap} The black background of ${map} is not in the ${kind}.`,
    ...cast.people.map((p) => moodOf(p.a)),
    ...placeWords(f),
    `${n ? 'Everybody is fully dressed, in the clothes of their own picture. ' : ''}Everything is in the light of the place, with soft shadows where something touches the floor.${kind === 'photo' ? ' Real surfaces, a real photograph.' : ''} No text.`,
  );
  return { images, text: out.filter(Boolean).join(' ') };
}
