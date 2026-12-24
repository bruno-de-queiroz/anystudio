/* One pass paints everybody into the place, after a map with their drawn poses: no word tells a pose.
   Qwen with its ControlNet, or (asRef) any model that gets the place and the map as references. */
import { dot, kindOf, wearing } from '../../shared';
import { sizeWords } from '../../../poses/figure';
import { likeImage, likeSay, noteOf, thing, type FrameText } from '../frame';
import type { FrameInput, ImageRef } from '../types';
import { carried, castOf, deeds, onePersonImage, placeInRow, placeWords, type Cast } from './common';
import { COVERED } from '../clothes';
import type { SceneFacts } from './facts';

type Pic = (i: ImageRef, n: string) => string;

/** One sentence for each person: the picture, the place in the row and, in 'words', the clothes. */
function personLine(f: FrameInput, p: Cast['people'][number], row: string, shown: string): string {
  const a = p.a;
  const cm = Math.round(p.heightM * 100);
  const child = p.heightM < 1.35;
  const words = f.wardrobe === 'words' && !!a.wear;
  const clothes = words ? `${wearing(a.wear)}, ` : '';
  const kept = words ? 'same face, hair and age.' : 'same face, hair and age, and exactly the same clothes and shoes, with the same sleeves.';
  const note = noteOf(a);
  return `The person${row} is ${a.n}, the person from ${shown}, ${clothes}${kindOf(a, p.heightM)}, ${cm} cm tall${sizeWords(a)}${child ? ', with the real proportions of a child of that height' : ''}: ${kept}${note ? ` ${dot(note)}` : ''}${child && p.liftsClothes ? ` ${COVERED}` : ''}`;
}

/** The things that stand in the view, and the props that are only held or noted. */
function thingLines(f: FrameInput, cast: Cast, does: (n: string) => string, pic: Pic): string[] {
  const placed = cast.things.map(
    (q) => `There is ${q.a.n}, ${thing(q.a, pic(q.a.i, q.a.n))}, ${Math.max(1, Math.round(q.heightM * 100))} cm tall${sizeWords(q.a)}, one time, exactly where the map shows it.`,
  );
  const held = carried(f, cast, does).map(({ a, holder }) => {
    const note = noteOf(a);
    return `There is ${a.n}, ${thing(a, pic(a.i, a.n))}, one time, in its real size. ${note ? dot(note) : `${holder} has it.`}`;
  });
  return [...placed, ...held];
}

/** The pictures that give the look: styles, lights and the frames to match. */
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
  const does = deeds(f.ask || '', [...cast.people, ...cast.things].map((q) => q.a.n));
  const images: FrameText['images'] = [];
  const pic: Pic = (i, t) => {
    images.push({ i, n: t });
    return `<image${images.length}>`;
  };
  const count = n > 1 ? `exactly ${n} people` : n ? 'exactly one person' : 'nobody';
  const out = [
    `A photo of ${asRef ? `the real place in ${pic('@stage', 'The place')}` : 'a real place'} with ${count} in it.${asRef ? ' The camera, the place and every thing in it stay exactly as they are.' : ''}`,
  ];
  const told: string[] = [];
  cast.people.forEach((p, i) => {
    out.push(personLine(f, p, placeInRow(i, n), pic(onePersonImage(p), p.a.n)));
    const act = does(p.a.n);
    if (act && !told.includes(act)) told.push(act);
  });
  out.push(...thingLines(f, cast, does, pic), ...lookLines(f, pic));
  const map = pic('@map', 'The poses');
  const follow = n ? `: ${n > 1 ? 'every person takes' : 'the person takes'} the place, size and pose of ${n > 1 ? 'their' : 'the'} stick figure in it` : '';
  out.push(`${map} is the map of this photo, in the same framing${follow}. It is only a guide: its black background, lines and dots are not in the photo.`);
  if (told.length) out.push(`What happens: ${told.join(' ')}${n ? ' How everybody stands is decided by the map alone.' : ''}`);
  out.push(
    ...placeWords(f),
    `${n ? 'Only the look of the people is taken from their pictures, not the pose and not the plain background. ' : ''}Real surfaces in the light of the place, with soft shadows where something touches the floor. A real photograph. No text.`,
  );
  return { images, text: out.filter(Boolean).join(' ') };
}

