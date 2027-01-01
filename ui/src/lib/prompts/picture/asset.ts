import { MADE } from '../../../model/assetTypes';
import { dot, hangs, hasFlue, isMain, isWhite, liesFlat, list, sizeSay, takes, tallOf, wearing } from '../shared';
import type { MakeInput, PropSeen, RoomMore, RoomWords } from './types';

export const VIEWS = { Character: MADE.Character.views, Prop: MADE.Prop.views, Background: MADE.Background.views };

export const sheetSay = (kind: 'face' | 'body'): string | undefined => VIEWS.Character.find((v) => v[2] === kind)?.[1];

export const SAME = (what: string): string =>
  `Every ${what} shows the very same person, with exactly the same face, age, skin, hair and hairstyle, at the same size and in the same even light.`;

export const PLAIN = 'Plain light grey background, soft even studio light without strong shadows. No lines, no borders, no labels, no text.';

export const SIX = `Six full-body views in one row, all at the same height, feet on the same line, with the same wide space between them and to the edges. From left to right: 1. front view, looking at the camera; 2. three-quarter front view, the body and the nose point to the left and both eyes are seen; 3. exact side view, the nose points to the left; 4. straight from behind; 5. exact side view, the nose points to the right; 6. three-quarter front view, the body and the nose point to the right and both eyes are seen. ${SAME('view')} Relaxed standing pose, arms hanging a little away from the body, the whole person seen from head to shoes in every view. ${PLAIN}`;

const FACE_ROWS = `First row: 1. front view, looking straight at the camera; 2. three-quarter view, the nose points to the left and both eyes are seen; 3. exact profile, the nose points to the left and one eye is seen; 4. from behind, only the back of the head. Second row: 5. three-quarter view, the nose points to the right and both eyes are seen; 6. exact profile, the nose points to the right and one eye is seen; 7. front view with the chin a little raised; 8. front view with the chin a little lowered, the eyes still look at the camera and the whole face is seen.`;

const wardrobeOf = (wear: string): string => (wear ? `Wardrobe: ${dot(wear)}` : '');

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

function characterSheet(c: MakeInput): string {
  const main = isMain(c.pics);
  const clothes = c.wear || c.pics.some((p) => p.use.trim() && p.as !== 'prop') ? '' : ', clothes, shoes';
  const words = c.wardrobe === 'words' && main && !!c.wear;
  const sentence = words
    ? `Turnaround sheet of one single person, the person in <image1>, ${wearing(c.wear)}: same face, hair, body and art style.`
    : `Turnaround sheet of one single person${main ? `, the person in <image1>: same face, hair, body${clothes} and art style` : ''}.`;
  const size = sizeSay(c);
  return `${sentence} ${takes(c.pics, 'person')} ${dot(c.look)} ${size ? `Body proportions of somebody who ${size}.` : ''} ${words ? '' : wardrobeOf(c.wear)} ${SIX}`;
}

function propSheet(c: MakeInput): string {
  const main = isMain(c.pics);
  const size = sizeSay(c);
  const second = c.forms?.trim()
    ? `in the other forms it can take, each one time: ${dot(c.forms)}`
    : hangs(c.n)
      ? 'unchanged, upright as it hangs on a wall, two times at the height of the eyes: turned a little to the left and turned a little to the right, its left and right edges straight up and down.'
      : 'unchanged, seen at an angle: from its front left corner and from its front right corner, both a little from above.';
  const material = c.pics.some((p) => p.use.trim()) ? '' : ', material and colours';
  const one = `one single object: ${dot(c.n)} ${main ? `It is the one in <image1>: same shape, parts${material}, but taken out of its place and shown whole. ` : ''}${hasFlue(c.n) ? 'Only the object itself, without the long pipe that leads from it to the wall or the ceiling: that pipe is a part of the building. Nothing is at the place of the pipe. ' : ''}${c.without?.length ? `Leave out the ${list(c.without)} that stands on it: its top is empty. ` : ''}${takes(c.pics, 'object')} ${dot(c.look)} ${dot(c.wear)}`;
  const paper = isWhite(c.n) ? 'dark grey background without any shadow on it' : 'light grey background';
  if (liesFlat(c.n)) return `One picture of ${one} It lies flat and is seen one time, exactly from straight above, in its true shape without any perspective: a round one is a perfect circle. The whole object is in the picture, in its middle, with a plain ${paper} all around it, even light. No people, no hands, no other objects, no labels, no text.`;
  return `Prop sheet of ${one} ${size ? `In reality it ${size}.` : ''} First row, four views of the very same object side by side, at the same size and well apart from each other: seen from the front, from its side, from the back, and straight from above. Second row, the same object ${second} Every view shows the whole object. Plain ${paper}, even light. No people, no hands, no other objects, no labels, no text.`;
}

export const NOBODY = 'Remove every person from <image1>, and their shadows. Keep the same place, camera, light, objects and art style. Nobody is in the picture.';

function placeAsk(c: MakeInput): string {
  const pics = c.pics;
  if (pics.length === 1 && isMain(pics)) return `${NOBODY} ${c.look || c.wear ? `Change only this: ${dot(c.look)} ${dot(c.wear)}` : ''}`;
  if (!pics.length) return `Wide view of an empty place. ${dot(c.n)} ${dot(c.look)} ${dot(c.wear)} Eye-level camera, the whole place is seen, with the floor or ground. Nobody is in the picture, no text. One single full-frame picture.`;
  const body = isMain(pics)
    ? `Edit <image1>. ${pics.slice(1).map((p, k) => (p.use.trim() ? `Add this from <image${k + 2}> to the place in <image1>, large and clearly seen: ${dot(p.use)} Leave out everything else of <image${k + 2}>, also its walls and view.` : `<image${k + 2}> shows more of the same place.`)).join(' ')} Remove every person and their shadows. Keep the walls, floor, windows, camera, light and art style of <image1>. ${dot(c.look)} ${dot(c.wear)}`
    : `One wide view of a real place, seen from inside it at eye level, made from the pictures. ${pics.map((p, k) => (p.use.trim() ? `How to use <image${k + 1}>: ${dot(p.use)}` : `<image${k + 1}> shows more of the same place.`)).join(' ')} ${c.look.trim() ? 'What the view shows: ' + dot(c.look) : ''} ${dot(c.wear)} One light and one art style. A plan or drawing among the pictures only tells where things are: do not show it, its lines or its text.`;
  return `${body} Nobody is in the picture.`;
}

/** A part of a place as its camera sees it in the panorama, in the style of the film and with what comes into it. The style is only taken over when it is said first. */
const LAMPS = /\b(\w*lamp|\w*light bulb|lantern|candle|torch|fire)/i; // one that is named is painted, also where none hangs

const outsideOf = (wear: string) => {
  const outside = wear.split(/[,;.]/).map((part) => part.trim()).filter((part) => part && !LAMPS.test(part)).join(', ');
  return outside && `Seen through a window it is: ${dot(outside)}`;
};

const onlyNew = (said: string, round?: boolean) => `Only this is new in the place, in exactly the number that is said, and nothing of it is there again: ${dot(said)} It has its real size and ${round ? 'is where it belongs' : 'stands on the floor or hangs on the walls'}.`;

const usesOf = (pics: MakeInput['pics'], first: number) => pics.map((p, k) => (p.use.trim() ? `Use <image${k + first}> for this: ${dot(p.use)}` : `<image${k + first}> shows how something in it looks.`));

const WHERE = ['on the left', 'in the middle', 'on the right'];

const whereAt = ({ n, at, cut }: PropSeen) => (cut ? `${n} at the ${cut} edge of the picture, which cuts it off` : `${n} ${WHERE[at < 0.36 ? 0 : at > 0.64 ? 2 : 1]}`);
const looksLike = (prop: PropSeen) => `the ${whereAt(prop)}${prop.look ? ` (${prop.look})` : ''}`;

const sheetOf = (prop: PropSeen, k: number) =>
  `<image${k}> is a sheet that shows the ${whereAt(prop)} from all its sides: there it is once${prop.cut ? '' : ' and whole'}, exactly this one, seen from where the camera is, in the light that is there.`;

function looksAs(count: number, place: string): string {
  if (!count) return '';
  const pictures = Array.from({ length: count }, (_, i) => `<image${i + 1}>`).join(' and ');
  return `${pictures} ${count > 1 ? 'show' : 'shows'} the same ${place} from ${count > 1 ? 'other cameras' : 'another camera'}: each thing looks exactly as there, in its shape, its parts, its material and its colour.`;
}

const wallOf = (at: number) => `<image${at}> shows what its walls are made of, with their moulding and their skirting board, straight from the front.`;
const floorOf = (at: number) => `<image${at}> shows what its floor is made of, straight from above, with what is far from the camera on top: the same pattern goes on in the right perspective.`;

const TURNED =
  '<image1> shows a place. Turn the camera all the way around in the same spot and take a new picture of the same place: what is behind the camera of <image1>. The horizon is straight. ' +
  'Nothing of what is seen in <image1> is there again. The same light, the same colours and the same art style as <image1>.';

/* Where no picture was made yet, the words say what is there. The panorama only guessed it, so just its sky is kept, and the ground of the photo */
const sayBehind = (said: string, wear: string) =>
  `The picture shows, from near to far: {ground}. A little further away, from the left to the right of the picture: {far: ${said.replace(/[{}]/g, '').trim()}} Above it is the sky: {sky}. ${wear.trim() && `The time of day, the weather and the light: ${dot(wear)}`}`;

/** A known place from a camera that is given as a depth picture. The first steps also hear the words alone, or the camera of a good picture may win.
   Doors and windows are only named where one is new or the camera sees one, or they are painted where none are. One that is seen but not named becomes a bare wall in a drawn style. {inside}, {there}, {sky} and {outside} are read from what the panorama has there, {ground} from the photo, {far: …} is thought up from the words in it. */
export function roomAsk(views: number, style: string, { said = '', pics = [], wear = '', round, horizon = -1, windows, props = [], small = [], wall, floor, behind }: RoomMore = {}): RoomWords {
  const place = round ? 'place' : 'room';
  const known = views + (wall ? 1 : 0) + (floor ? 1 : 0);
  const told = behind && said.trim();
  const say = (pictures: boolean) =>
    [
      `A still of a film, a ${place}, in full resolution, sharp from edge to edge.`,
      pictures ? 'Each thing is whole, with all its details.' : 'The depth picture says where every wall, corner and thing is.',
      pictures && (behind ? TURNED : looksAs(views, place)),
      pictures && wall && wallOf(views + 1),
      pictures && floor && floorOf(known),
      windows && `There is a ${windows.length ? `wide window in the wall, which goes on beyond the ${windows.join(' and the ')} edge of the picture` : 'window in the wall'}. Through it the outside is seen, clear and in full colour: {outside}`,
      !pictures && props.length > 0 && `In it are ${props.map(looksLike).join(', ')}.`,
      small.some((q) => !q.cut) && `Also there, small and whole: ${small.filter((q) => !q.cut).map(looksLike).join(', ')}.`,
      small.some((q) => q.cut) && `Also there: ${small.filter((q) => q.cut).map(looksLike).join(', ')}.`,
      told ? '' : said.trim() ? onlyNew(said, round) : 'Nothing else is in it.',
      /window/i.test(said) && outsideOf(wear),
      ...(pictures ? [...usesOf(pics, known + 1), ...props.map((prop, k) => sheetOf(prop, known + pics.length + 1 + k))] : []),
      horizon > 0 && horizon < 1 && `The horizon is a straight level line at ${Math.round(horizon * 100)} % of the height of the picture, measured from its top edge.`,
      told ? sayBehind(said, wear) : `The picture shows: ${round ? '{there}' : '{inside} Each material is crisp and in the right perspective.'}`,
      style && `The art style: ${style}`,
      'Nobody is in the picture, no text.',
    ]
      .filter(Boolean)
      .join(' ');
  return { prompt: say(false), late_words: say(true) };
}

export function placedAsk(said: string | undefined, pics: MakeInput['pics'], style: string, wear: string): string {
  const outside = outsideOf(wear);
  return [
    style ? `${style} Repaint <image1> in this art style, the whole picture.` : 'Edit <image1>.',
    'Everything in it stays where it is: the same camera, walls, corners, floor and ceiling.',
    said?.trim() && onlyNew(said),
    outside && `The light stays as it is in <image1>. ${outside}`,
    ...usesOf(pics.slice(1), 2),
    'Nobody is in the picture, no text.',
  ]
    .filter(Boolean)
    .join(' ');
}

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
