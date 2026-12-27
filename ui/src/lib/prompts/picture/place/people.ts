import { LOOK_START } from '../../../../model/knobs';
import { dot } from '../../shared';
import { COVERED } from '../clothes';
import { noteOf } from '../frame';
import type { PersonRequest } from '../types';
import type { Cast } from './common';

type Person = Cast['people'][number];

const FROM_BEHIND = 115; // degrees away from the camera

const sideSeen = (p: Person): string => `${p.turnDeg < 55 ? 0 : p.turnDeg < FROM_BEHIND ? 1 : 2}${p.looks === 'left' ? 'l' : 'r'}:${p.id}`;

const moodOf = (p: Person): string => (p.turnDeg < FROM_BEHIND ? (p.a.mood || '').trim().replace(/[.\s]+$/, '') : '');

function personText(p: Person, wardrobe: string, mood = ''): string {
  const same = p.turnDeg < FROM_BEHIND ? `The same face, hair, clothes and shoes.${mood && ` The look on the face: ${mood}.`}` : 'The same hair, clothes and shoes.';
  const own = [wardrobe, dot(noteOf(p.a)), p.child && p.liftsClothes && COVERED];
  const alone = 'Nothing else of <image3> is seen in the picture.';
  const room = 'Keep the room and the camera of <image1>.';
  const text =
    p.cut === 'chest'
      ? [
          'Add the person from <image2> to <image1>, close to the camera. <image3> is only a pose reference: the head and shoulders are exactly where they are in it, in the same size, and the lower edge of the picture cuts the body off at the chest.',
          alone, same, ...own, 'Painted in the style of the room, lit by its light.', room,
        ]
      : [
          `Add the person from <image2> to <image1>. <image3> is only a pose reference: the person takes exactly the pose, place, size and proportions shown there, with the head, both arms${p.cut ? ' and hands' : ', hands, legs and feet'} where they are in it.`,
          '{pose}', alone, same, ...own,
          `Add only this one person, in natural proportions, painted in the style of the room, lit by its light${p.cut ? '' : ', with a soft shadow where they touch the ground'}.`,
          room, p.cut && 'The lower edge of the picture cuts the person off at the legs.',
        ];
  return text.filter(Boolean).join(' ');
}

/** Each person is painted on their own, the last one on top. The words say only what the pictures cannot show; {pose} is read from the mannequin. */
export const peopleOf = (cast: Cast, wardrobe = ''): PersonRequest[] =>
  cast.people.map((p) => ({
    look: p.a.one ? p.a.i : '@one' + sideSeen(p),
    lines: '@lines:' + p.id,
    ...(p.cut !== 'chest' && { body: '@body:' + p.id }),
    at: p.at,
    words: personText(p, dot(wardrobe), moodOf(p)),
    ...(moodOf(p) && { without: personText(p, dot(wardrobe)), strength: p.a.strong ?? LOOK_START }),
  }));
