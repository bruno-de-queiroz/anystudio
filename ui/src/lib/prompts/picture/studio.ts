/*
 * A character posed in the plain studio: single, turntable or grid. The pose goes into the model as a
 * picture of the skeleton ('@pose'), never in words.
 */
import { dot, isMain, kindOf, sizeSay, takes, wearing } from '../shared';
import { byAngle } from './angles';
import { PLAIN, SAME, VIEWS } from './asset';
import { COVERED } from './clothes';
import type { MakeInput, MakePicture } from './types';

/** What the 3D studio measured. Without it a person stands and faces the camera. */
export interface StudioFacts {
  /** How far the person is turned from the camera, and to which side of the picture. */
  turnDeg: number;
  looks: 'left' | 'right';
  heightM: number;
  /** The figure sits, in the ready pose "sit". */
  sits: boolean;
  /** Rows of the drawn sheet: 1 or 2. */
  rows: number;
}

/** Turntable: six views of the body. Grid: eight portraits. Empty: one picture. */
export const turnOf = (c: MakeInput): 'body' | 'face' | '' => c.multi ?? (c.view ? '' : 'body');

/** The asset as it is stored (for a view) or as the form describes it (a new one). */
function described(c: MakeInput) {
  const v = c.view;
  if (!v) return { look: c.look, wear: c.wear, how: c.how, size: sizeSay(c) };
  return { look: v.look, wear: v.wear.trim(), how: v.how ?? '', size: sizeSay({ tall: v.tall, wide: v.wide, kg: v.kg }) };
}

function shotSays(t: 'body' | 'face' | '', who: string, pose: string, s: StudioFacts): string {
  const each = t ? `the matching skeleton in ${pose}, and is cut off where that skeleton is cut off` : `the skeleton in ${pose}, and is cut off by the edge of the picture where the skeleton is`;
  const lines = `takes the exact pose, place and size of ${each}. The coloured lines themselves are not in the picture.`;
  if (t === 'body') {
    const order = s.rows > 1
      ? 'First row: from the front, turned a little to the left, from the left side. Second row: from behind with only the back of the head seen, from the right side, turned a little to the right.'
      : 'From left to right: from the front, turned a little to the left, from the left side, from behind with only the back of the head seen, from the right side, turned a little to the right.';
    return `Six full-body views of the very same person, ${who}, in ${s.rows > 1 ? 'two rows of three' : 'one row'} on one continuous background. Every view ${lines} ${order}`;
  }
  if (t === 'face') {
    return `Eight portraits of the very same person, ${who}, in two rows of four on one continuous background. Every portrait ${lines} First row: from the front, turned a little to the left, exact profile to the left, from behind with only the back of the head seen. Second row: turned a little to the right, exact profile to the right, from the front with the chin a little raised, from the front with the chin a little lowered. Neutral, relaxed face, mouth closed, eyes open.`;
  }
  const lr = s.looks;
  const from = byAngle(s.turnDeg, ['from the front', `turned a little to the ${lr}`, `from the side, the nose points to the ${lr}`, `from behind, turned a little to the ${lr}`, 'from behind, only the back of the head is seen']);
  return `One picture of ${who}, seen one time, ${from}. The person ${lines}`;
}

/** The words of the user for a view, unless they are only the name of the usual views, which the skeleton shows. */
function saidOf(c: MakeInput, sits: boolean): string {
  const say = c.say ?? '';
  if (!c.view || !say.trim()) return '';
  const usual = VIEWS.Character.some((v) => v[1] === say) || say === 'The whole body seen from the front';
  return !usual || (c.vn === 'Sitting' && sits) ? dot(say.trim()) : '';
}

/** `pictures` are the references without the pose, which comes last (`<image n+1>`). */
export function studioAsk(c: MakeInput, pictures: MakePicture[], s: StudioFacts): string {
  const t = turnOf(c);
  const a = described(c);
  const first = isMain(pictures);
  const wear = c.wear.trim();
  const other = !!c.view && !!wear && wear !== a.wear;
  const words = c.wardrobe === 'words' && first && !!wear;
  const person = first ? 'the person in <image1>' : kindOf({ look: c.look, wear }, s.heightM);
  const who = words ? `${person}, ${wearing(wear)}` : person;
  const each = t === 'face' ? 'portrait' : 'view';
  const same = first ? `The very same person as in <image1>: same face, age, hair and body${other || wear ? '' : ', clothes and shoes'}, but not the pose of <image1>.` : '';
  return `${shotSays(t, who, `<image${pictures.length + 1}>`, s)} ${takes(pictures, 'person')} ${same} ${dot(first ? a.look : c.look)} ${wear && !words ? `Wardrobe: ${dot(wear)}` : ''} ${other && first ? 'The clothes of <image1> are not used.' : ''} ${a.size ? `Body proportions of somebody who ${a.size}.` : ''} ${s.heightM < 1.35 ? COVERED : ''} ${saidOf(c, s.sits)} ${a.how?.trim() ? `Note: ${dot(a.how)}` : ''} ${t ? SAME(each) : ''} ${PLAIN}`;
}
