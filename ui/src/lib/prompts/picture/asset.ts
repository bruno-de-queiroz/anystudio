/* The texts that paint a new character, prop or place, and one new view of one. The wording is the
   one the app has always sent: the spaces inside each text are kept, so the recorded texts match. */
import { dot, isMain, sizeSay, takes, tallOf } from '../shared';
import type { MakeInput } from './types';

/* ---------- the views an asset can have ---------- */

/** Views of a prop, by the side it turns to. Their names also tell the camera which side to show. */
export const PROP_VIEWS: [string, string][] = [
  ['From the side', 'Seen exactly from its side, turned by 90 degrees'],
  ['From the back', 'Seen from behind, turned by 180 degrees, so that the side that was hidden is seen'],
  ['From above', 'Seen straight from above, looking down on it'],
];

/** The views each kind of asset can get: name, description, and the kind of sheet when it is one. */
export const VIEWS: Record<'Character' | 'Prop' | 'Background', [string, string, ('face' | 'body')?][]> = {
  Prop: PROP_VIEWS,
  Character: [
    ['The face', 'A close portrait of the face, looking at the camera'],
    ['The back', 'The whole body seen from behind'],
    ['The side', 'The whole body seen from the side'],
    ['Sitting', 'Sitting on a plain stool, the whole body is seen'],
    ['Face close-ups', 'Eight portraits of the face, from all sides', 'face'],
    ['All angles', 'Six views of the whole body, turning step by step', 'body'],
  ],
  Background: [
    ['The other way', 'Seen from the opposite end of the place, looking back'],
    ['From above', 'Seen from high up in a corner, looking down'],
    ['A detail', 'A close look at one corner of the place'],
  ],
};

/** The description of a sheet kind, as the views list says it. */
export const sheetSay = (kind: 'face' | 'body'): string | undefined => VIEWS.Character.find((v) => v[2] === kind)?.[1];

/* ---------- sentences shared by the sheets ---------- */

export const SAME = (what: string): string =>
  `Every ${what} shows the very same person, with exactly the same face, age, skin, hair and hairstyle, at the same size and in the same even light.`;

export const PLAIN = 'Plain light grey background, soft even studio light without strong shadows. No lines, no borders, no labels, no text.';

/** Six full-body views in one row: the turnaround of a person. */
export const SIX = `Six full-body views in one row, all at the same height, feet on the same line, with the same wide space between them and to the edges. From left to right: 1. front view, looking at the camera; 2. three-quarter front view, the body and the nose point to the left and both eyes are seen; 3. exact side view, the nose points to the left; 4. straight from behind; 5. exact side view, the nose points to the right; 6. three-quarter front view, the body and the nose point to the right and both eyes are seen. ${SAME('view')} Relaxed standing pose, arms hanging a little away from the body, the whole person seen from head to shoes in every view. ${PLAIN}`;

/** The words of the nose-and-eyes sheet of faces, which every face sheet shares. */
const FACE_ROWS = `First row: 1. front view, looking straight at the camera; 2. three-quarter view, the nose points to the left and both eyes are seen; 3. exact profile, the nose points to the left and one eye is seen; 4. from behind, only the back of the head. Second row: 5. three-quarter view, the nose points to the right and both eyes are seen; 6. exact profile, the nose points to the right and one eye is seen; 7. front view with the chin a little raised; 8. front view with the chin a little lowered, the eyes still look at the camera and the whole face is seen.`;

/** A clothes sentence of the one picture, in its own words or in the picture's sentence. */
const wardrobeOf = (wear: string): string => (wear ? `Wardrobe: ${dot(wear)}` : '');

/* ---------- a new asset ---------- */

/** The text that makes a new sheet, prop sheet or place from its reference pictures. */
export function makeAsk(c: MakeInput): string {
  switch (c.t) {
    case 'Character':
      return characterSheet(c);
    case 'Prop':
      return propSheet(c);
    case 'Background':
      return placeAsk(c);
  }
}

/** A turnaround of one person. With wardrobe 'words' and a picture, the clothes are said with the picture number. */
function characterSheet(c: MakeInput): string {
  const main = isMain(c.pics);
  const clothes = c.wear || c.pics.some((p) => p.use.trim()) ? '' : ', clothes, shoes';
  const words = c.wardrobe === 'words' && main && !!c.wear;
  const sentence = words
    ? `Turnaround sheet of one single person, the person in <image1>, wearing ${dot(c.wear).replace(/\.$/, '')}: same face, hair, body and art style.`
    : `Turnaround sheet of one single person${main ? `, the person in <image1>: same face, hair, body${clothes} and art style` : ''}.`;
  const size = sizeSay(c);
  return `${sentence} ${takes(c.pics, 'person')} ${dot(c.look)} ${size ? `Body proportions of somebody who ${size}.` : ''} ${words ? '' : wardrobeOf(c.wear)} ${SIX}`;
}

/** A prop sheet: one object from four sides, and in its other forms. */
function propSheet(c: MakeInput): string {
  const main = isMain(c.pics);
  const size = sizeSay(c);
  const forms = c.forms?.trim()
    ? `the other forms it can take, each one time: ${dot(c.forms)}`
    : 'two other positions or forms that such an object has in daily use, for example open, folded or lying down.';
  const material = c.pics.some((p) => p.use.trim()) ? '' : ', material and colours';
  return `Prop sheet of one single object: ${dot(c.n)} ${main ? `It is the one in <image1>: same shape, parts${material}, but taken out of its place and shown whole. ` : ''}${takes(c.pics, 'object')} ${dot(c.look)} ${dot(c.wear)} ${size ? `In reality it ${size}.` : ''} First row, four views of the very same object side by side, at the same size and well apart from each other: seen from the front, from its side, from the back, and straight from above. Second row, the same object in ${forms} Every view shows the whole object. Plain light grey background, even light. No people, no hands, no other objects, no labels, no text.`;
}

/** Removes every person from the place picture. */
export const NOBODY = 'Remove every person from <image1>, and their shadows. Keep the same place, camera, light, objects and art style. Nobody is in the picture.';

/** A place: one picture is cleaned of people, more are edited or mixed, and none gives a wide empty view. */
function placeAsk(c: MakeInput): string {
  const pics = c.pics;
  if (pics.length === 1 && isMain(pics)) return `${NOBODY} ${c.look || c.wear ? `Change only this: ${dot(c.look)} ${dot(c.wear)}` : ''}`;
  if (!pics.length) return `Wide view of an empty place. ${dot(c.n)} ${dot(c.look)} ${dot(c.wear)} Eye-level camera, the whole place is seen, with the floor or ground. Nobody is in the picture, no text. One single full-frame picture.`;
  const body = isMain(pics)
    ? `Edit <image1>. ${pics.slice(1).map((p, k) => (p.use.trim() ? `Add this from <image${k + 2}> to the place in <image1>, large and clearly seen: ${dot(p.use)} Leave out everything else of <image${k + 2}>, also its walls and view.` : `<image${k + 2}> shows more of the same place.`)).join(' ')} Remove every person and their shadows. Keep the walls, floor, windows, camera, light and art style of <image1>. ${dot(c.look)} ${dot(c.wear)}`
    : `One wide view of a real place, seen from inside it at eye level, made from the pictures. ${pics.map((p, k) => (p.use.trim() ? `How to use <image${k + 1}>: ${dot(p.use)}` : `<image${k + 1}> shows more of the same place.`)).join(' ')} ${c.look.trim() ? 'What the view shows: ' + dot(c.look) : ''} ${dot(c.wear)} One light and one art style. A plan or drawing among the pictures only tells where things are: do not show it, its lines or its text.`;
  return `${body} Nobody is in the picture.`;
}

/* ---------- one view of an asset ---------- */

/** The text of one more view: a single picture, or one of the sheets of a character. */
export function viewAsk(c: MakeInput): string {
  const view = c.view!;
  const base = view.t === 'Prop' ? '' : view.wear.trim();
  const said = dot(c.say);
  const wear = c.wear.trim();
  const size = sizeSay({ cm: +c.cm || Math.round(tallOf({ t: view.t, look: view.look, wear: view.wear, tall: view.tall }) * 100) * (view.t === 'Character' ? 1 : 0), w: c.w, kg: c.kg });
  const how = c.how.trim() ? `Note: ${dot(c.how)}` : '';
  if (view.t === 'Prop') {
    return `One new picture of the object in <image1>, not a sheet: ${said} ${takes(c.pics, 'object')} It is the very same object: same shape, parts, proportions, material, colours and pattern as in <image1>, unless the view asks for another form. ${dot(c.look)} ${size ? `In reality it ${size}.` : ''} ${how} The whole object is seen once, large and in the middle. Plain light grey background, even light. No people, no hands, no other objects, no text.`;
  }
  if (view.t === 'Background') {
    return `Another view of the place in <image1>. ${said} ${takes(c.pics, 'place')} It is the very same place: same walls, windows, floor, furniture, colours and art style${wear && wear !== base ? `, but in another light: ${dot(wear)}` : ', and the same light.'} ${dot(c.look)} ${how} Nobody is in the picture, no text. One single full-frame picture.`;
  }
  if (c.multi) return sheetView(c, base, said, size);
  const others = wear && wear !== base ? `, but in other clothes. Wardrobe: ${dot(wear)} The clothes of <image1> are not used.` : `, clothes and shoes.${wear ? ` Wardrobe: ${dot(wear)}` : ''}`;
  return `One new picture of the person in <image1>, not a sheet: ${said} ${takes(c.pics, 'person')} It is the very same person: same face, hair and body${others} ${dot(c.look)} The person ${size}. ${how} The person is seen one time. Plain light grey background, even light, no text.`;
}

/** A face or turnaround sheet of one person, made from its picture (<image1>). The sheet's own description is left out when it was the one asked for. */
function sheetView(c: MakeInput, base: string, said: string, size: string): string {
  const wear = c.wear.trim();
  const otherWear = wear && wear !== base ? `In other clothes. Wardrobe: ${dot(wear)} The clothes of <image1> are not used.` : '';
  const kind = c.multi as 'face' | 'body';
  const extra = said === dot(sheetSay(kind)) ? '' : said;
  const how = c.how.trim() ? `Note: ${dot(c.how)}` : '';
  if (kind === 'face') {
    return `Face reference sheet of one single person, the person in <image1>: same face, hair, age${otherWear ? '' : ', clothes'} and art style. ${takes(c.pics, 'person')} ${dot(c.look)} ${otherWear} Eight head-and-shoulders portraits in two rows of four, all at the same size and evenly spaced. Every portrait shows the whole head, the neck and the shoulders in ${otherWear ? 'these clothes' : 'the clothes of <image1>'}. ${FACE_ROWS} ${extra} ${SAME('portrait')} Neutral, relaxed face, mouth closed, eyes open, the hair never hides the eyes. ${PLAIN} ${how}`;
  }
  return `Turnaround sheet of one single person, the person in <image1>: same face, hair, body${otherWear ? '' : ', clothes, shoes'} and art style. ${takes(c.pics, 'person')} ${dot(c.look)} ${size ? `Body proportions of somebody who ${size}.` : ''} ${otherWear} ${extra} ${SIX} ${how}`;
}
