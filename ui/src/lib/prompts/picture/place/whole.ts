import { dot } from '../../shared';
import { COVERED } from '../clothes';
import { moodOf, noteOf, thing, type FrameText } from '../frame';
import type { FrameInput } from '../types';
import { noted, type Cast } from './common';
import type { SceneFacts } from './facts';
import { lookOf, type Pic } from './guided';

/* whatever grain the view shows, the model paints it in that size. So it gets plain surfaces, and the real ones from the photo */
const PHOTO = '<photo>';
const TASK = {
  room: (view: string, photo: boolean) => `${view} is only a plan of the space: it shows where every wall, edge, line and thing is, seen from this camera. Its large surfaces are only filled with one plain colour. Everything else that it shows is there in the finished still too, at its place and as large: also each small thing on a wall. Paint the finished still of a film from this plan: the same camera, and every wall, corner, line and thing at its place and in its size.${photo ? ` The surfaces of the room get the real materials of ${PHOTO}, in the same colours, as fine and as detailed as there and in the same real size.` : ''}`,
  open: (view: string, photo: boolean) => `${view} is only a plan of the space: it shows where every edge, surface and thing is, seen from this camera. It is blurred and only filled with plain colours. Paint the finished still of a film from this plan: the same camera, and every edge, surface and thing at its place and in its size, whole and with real depth.${photo ? ` Everything gets the real materials of ${PHOTO}, in the same colours, as fine and as detailed as there, and is painted in exactly the same way.` : ''}`,
};
/* without the second half a wall of plaster has no window any more. But what the words name is painted, also where the camera sees none */
function madeOf(view: string, surfaces: string[], window?: boolean): string {
  const above = surfaces.includes('ceiling');
  const named = [window && 'each window with the view through it', above && 'each beam'].filter(Boolean).join(', ');
  return `Every surface has the texture of its real material in its real size, as fine as the eye sees it from this far away, with crisp joints. {made: ${surfaces.join(', ')}} These are only the materials. All that ${view} shows on the walls${above ? ' and overhead' : ''} stays exactly where it is, as large as it is, whole and sharp${named && `: ${named}`}. Nothing is added that ${view} does not show.`;
}
/* water or a sky that the camera does not see is not named, or the model steps back until it sees it */
function landOf(view: string, surfaces: string[], photo: boolean): string {
  const sky = surfaces.includes('sky');
  const ground = surfaces.includes('ground') && `{made: ground}${sky ? ` {if water: The water has fine small ripples, in the colours of ${view}.}` : ''}`;
  return [
    'Every surface has the texture of its real material in its real size, as fine as the eye sees it from this far away, with crisp joints.',
    ground,
    sky && photo && `The sky is painted with the same fine detail as in ${PHOTO}, in the colours and with the shapes of ${view}.`,
    `All that ${view} shows stays exactly where it is, as large as it is, whole and sharp.`,
    `{things: There stand, near and far, exactly where and as large as ${view} shows them:}`,
  ].filter(Boolean).join(' ');
}
const EVEN = { // no floor, ceiling, window or door is named: where the camera sees none, the model would step back until it does, or paint one
  room: 'The light is the soft even light of <image1>: every wall and everything else has one even brightness from end to end, with only a soft shadow right under each thing.',
  open: 'The light is the light of <image1>, with only a soft shadow right under each thing.',
};
const SAME = {
  room: 'The walls, the floor and everything else of the place are made exactly as there, with the same materials, the same colours and the same fine detail.',
  open: 'What <image1> shows of the place is made exactly as there, with the same materials, the same colours and the same brushwork. Nothing is added that <image1> does not show.',
};
const NOBODY = { room: 'The room is empty of people.', open: 'Nobody is there.' };
/* a window that the words name is painted, also where the camera sees none. The view has them all */
const SOURCE = '(window|door|lamp|lantern|candle|stove|fire|fireplace)s?\\b';
const FROM = new RegExp(`\\s*\\b((coming|falling|streaming|shining) )?(from|through|by|of) (the |a |an |its |two |some )?([\\w-]+ ){0,2}?${SOURCE}`, 'gi');
const PLAIN = /^((natural|normal|bright|soft|clear|white) )*(day|sun)?light[,;.]?$/i; // as a tint it turns blue
const NAMES = new RegExp(`\\b${SOURCE}`, 'i');
const BEHIND = 115; // degrees away from the camera
const NTH = ['first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh', 'eighth'];

/* people from left to right, as the picture shows their figures */
function figureOf(k: number, all: number): string {
  if (all === 1) return 'The grey figure';
  if (all < 4) return `The grey figure ${k === 0 ? 'on the left' : k === all - 1 ? 'on the right' : 'in the middle'}`;
  return `The ${NTH[k] ?? 'last'} grey figure from the left`;
}

/* what a scene or the film says of a lamp or a window is in the panorama already */
const lightOf = ({ light, temp, own }: FrameInput['photo']): string =>
  [light, temp].map((x) => dot((x ?? '').replace(FROM, '').split(/(?<=[,;.])\s*/).filter((part) => own || !(NAMES.test(part) || PLAIN.test(part))).join(' ').replace(/[,;]\s*$/, ''))).filter(Boolean).join(' ');

/* without it the model takes the torn edges of the view for the shape of a thing */
function upClose(view: string, page: string, props: string[]): string {
  const names = props.map((n) => `the ${n}`);
  return `${page} shows the things of ${view} up close: ${[names.slice(0, -1).join(', '), names.at(-1)].filter(Boolean).join(' and ')}. In ${view} each of them has its right place, size and direction, but ragged edges and little detail: paint it there with the clean shape, the straight edges and the fine materials of ${page}.`;
}

function facing(p: Cast['people'][number]): string {
  if (p.turnDeg >= BEHIND) return `The person is seen from behind, with the back to the camera${p.turnDeg < 150 ? `, turned a little to the ${p.looks} of the picture` : ' and the face away from it'}.`;
  return p.turnDeg > 55 ? `The person is seen from the side, and faces the ${p.looks} of the picture.` : '';
}

/** The view of the panorama with every prop and figure in it is redrawn as the picture, in one go. The words are the same for every frame, so that a place stays the same from frame to frame. */
export function wholeText(f: FrameInput, cast: Cast, { around = 'room', props = [], surfaces = [], window, furnished }: Pick<SceneFacts, 'around' | 'props' | 'surfaces' | 'window' | 'furnished'>): FrameText {
  const images: FrameText['images'] = [];
  const pic: Pic = (i, n) => {
    images.push({ i, n });
    return `<image${images.length}>`;
  };
  const view = pic('@plan', 'The place with everything in it, from this camera');
  const light = around === 'open' && !f.photo.own ? '' : lightOf(f.photo); // under the sky a tint becomes a sun, another one for every camera
  const people = [...cast.people].sort((a, b) => a.at[0] + a.at[2] / 2 - b.at[0] - b.at[2] / 2);
  const photo = f.assets.find((a) => a.t === 'Background' && a.i);
  const text = [
    TASK[around](view, !!photo),
    light && f.photo.own
      ? `Relight ${view}: ${light} The place and the things keep their own colours under this light, and nothing is added to the place.`
      : EVEN[around],
    light && !f.photo.own && `Every wall and every thing keeps exactly its colours of ${view}. Only a slight tint lies over the whole picture, like a colour filter on the camera: ${light}`,
    f.art.style?.trim() ? `The art style: ${dot(f.art.style)}` : 'A real live-action film shot, sharp from edge to edge.',
    around === 'open' ? landOf(view, surfaces, !!photo) : surfaces.length && madeOf(view, surfaces, window),
    surfaces.length && furnished && `{things: In the room stand and hang, exactly where and as large as ${view} shows them:}`, // what no words name is left out
    ...people.map((p, k) => {
      const sheet = pic(p.a.i, p.a.n);
      return [
        `${figureOf(k, people.length)} in ${view} is the person of ${sheet}: in its place, with exactly its size, its pose and the direction it faces, and with ${p.turnDeg < BEHIND ? 'the face, ' : ''}the hair${p.cut ? ' and the clothes' : ', the clothes and the shoes'} of ${sheet}.`,
        p.cut && `The lower edge of the picture cuts the person off at the ${p.cut}, as in ${view}.`,
        facing(p),
        p.cut ? p.pose.replace(/^The person stands\. ?/, '') : p.pose,
        ...cast.things.filter((x) => x.held?.by === p.id).map(({ a, held }) => `The ${held!.hand} of the person ${held!.hand === 'hands' ? 'hold' : 'holds'} the ${a.n}, ${thing(a, pic(a.i, a.n))}, with the fingers closed around its handle or edge. It is there one time, at its place in ${view} and in its size.`),
        p.turnDeg < BEHIND && moodOf(p.a),
        dot(f.art.wardrobe),
        dot(noteOf(p.a)),
        p.child && p.liftsClothes && COVERED,
      ].filter(Boolean).join(' ');
    }),
    people.length ? 'Nobody else is there.' : NOBODY[around],
    ...cast.things.filter((x) => !x.held).map(({ a }) => `The ${a.n} in ${view} is ${thing(a, pic(a.i, a.n))}: there one time, at its place and in its size.`), // what no words name is left out
    ...noted(f, cast).map((a) => `There is ${a.n}, ${thing(a, pic(a.i, a.n))}, one time, in its real size. ${dot(noteOf(a))}`),
    ...lookOf(f, view, pic, true),
    props.length && upClose(view, pic('@things', 'The props of the place up close'), props),
    photo && `${pic(photo.i, photo.n)} is a finished picture of the same place from another camera. Its camera and its layout are not copied. ${SAME[around]}`,
  ];
  return { images, text: text.filter(Boolean).join(' ').replaceAll(PHOTO, `<image${images.length}>`) };
}
