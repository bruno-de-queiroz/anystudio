/* Helpers that the clip texts and the picture texts share: sentences, sizes, a person in words, the camera in
   words, and the notes of the film, the scenes and the frames. Plain functions, no state. */
import type { AssetType } from '../../../model';
import type { ClipFrame, ClipProject, Role } from './types';

/* ---------- formats and sizes ---------- */

/** The film's shapes: the picture size H3 works at, in pixels. Steps of 32. */
export const FORMATS: Record<string, [number, number]> = {
  '16:9': [1344, 768],
  '1.85:1': [1376, 736],
  '2.39:1': [1568, 672],
  '4:3': [1024, 768],
  '1:1': [768, 768],
  '4:5': [768, 960],
  '9:16': [768, 1344],
};

/** The smaller size of a draft that is only used to find older keys. */
export const DRAFT_SIZES: Record<string, [number, number]> = {
  '16:9': [672, 384],
  '1.85:1': [704, 384],
  '2.39:1': [768, 320],
  '4:3': [512, 384],
  '1:1': [448, 448],
  '4:5': [384, 480],
  '9:16': [384, 672],
};

/** Width over height of the film's shape. */
export const formatAspect = (format: string): number => {
  const [w, h] = FORMATS[format]!;
  return w / h;
};

/* ---------- sentences ---------- */

/** A text as one sentence: trimmed, with a full stop at the end. Empty stays empty. */
export const dot = (text: string | undefined | null): string =>
  text ? String(text).trim().replace(/[.\s]*$/, '.') : '';

/** The first letter in capitals. */
export const upFirst = (text: string): string => text.charAt(0).toUpperCase() + text.slice(1);

/** A sentence that a note can change: "..., except where this note says otherwise: note." */
export const withNote = (text: string, note: string): string =>
  note ? `${text.replace(/\.$/, '')}, except where this note says otherwise: ${dot(note)}` : text;

/** The prefix of a note in the text of a clip or a picture. Music, voices, clothes and colours have one. */
const TAG: Record<string, string> = { music: 'Music: ', voice: 'Voices: ', wardrobe: 'Wardrobe: ', palette: 'Colours: ' };

/** One note as a line: its tag, then the sentence. Empty gives nothing. */
export const lineOf = (key: string, text: string): string => (text ? (TAG[key] ?? '') + dot(text) : '');

/* ---------- describing a person or a thing ---------- */

/** The part of an asset that a size sentence needs. Sizes are in metres and kilograms. */
export interface Sized {
  tall?: number;
  wide?: number;
  kg?: number;
}

/** The real size in words: "is 170 cm tall and weighs 62 kg". Empty when the size is not known. */
export function sizeSay(a: Sized): string {
  const cm = Math.round((a.tall || 0) * 100);
  const wide = Math.round((a.wide || 0) * 1000) / 10;
  const parts = [
    cm > 0 && `is ${cm} cm tall`,
    wide > 0 && `is ${wide} cm wide`,
    (a.kg ?? 0) > 0 && `weighs ${a.kg} kg`,
  ].filter((x): x is string => typeof x === 'string');
  if (parts.length > 1) return `${parts.slice(0, -1).join(', ')} and ${parts.at(-1)}`;
  return parts[0] ?? '';
}

/** What a person or thing is, in its look and clothes. A prop is always 30 cm. Years and words give the rest. */
export interface Described extends Sized {
  t: AssetType;
  look?: string;
  wear?: string;
}

/** The height in metres: the size if it is set, else what the look and the clothes say. */
export function heightOf(a: Described): number {
  if (a.tall) return a.tall;
  if (a.t === 'Prop') return 0.3;
  const text = `${a.look || ''} ${a.wear || ''}`.toLowerCase();
  const cm = /\b([6-9]\d|1\d\d|2[01]\d)\s?cm\b/.exec(text);
  const m = /\b([12][.,]\d\d?)\s?m\b/.exec(text);
  if (cm) return Number(cm[1]) / 100;
  if (m) return Number(m[1]!.replace(',', '.'));
  const years = /\b(\d{1,2})[ -]?(?:years?|yrs?)\b/.exec(text);
  const grown = /\b(woman|man|mother|mom|mum|father|dad|adult|grand(ma|pa|mother|father))\b/.exec(text);
  if (years && Number(years[1]) < 17 && !(grown && grown.index < years.index))
    return Number((0.77 + 0.065 * Number(years[1])).toFixed(2));
  if (!grown && /\b(toddler|baby)\b/.test(text)) return 0.9;
  if (!grown && /\b(child|kid|girl|boy)\b/.test(text)) return 1.2;
  return 1.7;
}

/** "a woman", "a small boy"... from the words of the look and clothes, and the height. */
export function kindOf(a: Pick<Described, 'look' | 'wear'>, height: number): string {
  const text = `${a.look || ''} ${a.wear || ''}`.toLowerCase();
  const at = (re: RegExp) => {
    const m = re.exec(text);
    return m ? m.index : 1e9;
  };
  const woman = at(/\b(woman|girl|female|she|her|lady|mother|mom|mum|wife|daughter|sister|grandma|grandmother)\b/);
  const man = at(/\b(man|boy|male|he|his|guy|father|dad|husband|son|brother|grandpa|grandfather)\b/);
  const small = height < 1.35;
  if (woman === man) return small ? 'a small child' : 'an adult';
  if (woman < man) return small ? 'a small girl' : 'a woman';
  return small ? 'a small boy' : 'a man';
}

/** The clothes of a character, as text. A prop has none. */
export const wearOf = (t: AssetType, wear: string | undefined): string => (t === 'Prop' ? '' : (wear ?? '').trim());

/* ---------- the camera in words ---------- */

const DIRECTIONS = [
  'front view',
  'front-right quarter view',
  'right side view',
  'back-right quarter view',
  'back view',
  'back-left quarter view',
  'left side view',
  'front-left quarter view',
];

/** Where the camera looks from, how high it is, and how far: "front view, eye-level shot, medium shot". */
export function cameraWords(c: { yaw: number; pitch: number; dist: number; lens: number; ty?: number }, aspect: number): string {
  // A negative yaw gives an index below 0, which has no name: the text then reads "undefined". Kept as it was.
  const direction = DIRECTIONS[Math.floor(((c.yaw % 360) + 22.5) / 45) % 8];
  const v = c.pitch;
  const angle = v < -15 ? 'low-angle shot' : v < 15 ? 'eye-level shot' : v < 45 ? 'elevated shot' : 'high-angle shot';
  let distance: string;
  if (c.ty != null) {
    const h = (Math.min(20.25, 36 / aspect) * c.dist) / c.lens;
    distance = h > 2.6 ? 'wide shot' : h > 1.4 ? 'full shot' : h > 0.7 ? 'medium shot' : 'close-up';
  } else {
    const z = ((c.lens / c.dist / 5.35 - 1) / 0.0875);
    distance = z < 2 ? 'wide shot' : z < 6 ? 'medium shot' : 'close-up';
  }
  return `${direction}, ${angle}, ${distance}`;
}

/* ---------- the notes: film, scene, frame ---------- */

/** The notes of each role that a clip can use, in the order of the app. Set is not a note; it is the 3D set. */
export const ROLE_KEYS: Record<Role, { film: string[]; scene: string[]; frame: string[] }> = {
  art: {
    film: ['style', 'palette', 'world'],
    scene: ['set', 'dressing', 'wardrobe', 'palette'],
    frame: ['feature', 'dressing', 'wardrobe'],
  },
  photo: {
    film: ['lens', 'texture'],
    scene: ['light', 'temp', 'camera', 'lens'],
    frame: ['light', 'move', 'focus'],
  },
  sound: {
    film: ['world', 'music', 'voice'],
    scene: ['ambience', 'room', 'music'],
    frame: ['fx', 'voice', 'music'],
  },
};

/** The names of the notes of a role, once each, without the 3D set. */
export const noteNames = (ro: Role): string[] => {
  const k = ROLE_KEYS[ro];
  return [...new Set([...k.film, ...k.scene, ...k.frame])].filter((x) => x !== 'set');
};

/** A note of a frame: its own, else its scene's, else the film's. */
export function noteOf(p: ClipProject, f: ClipFrame, ro: Role, key: string): string {
  const own = f.d?.[ro]?.[key];
  if (own) return own;
  const scene = p.scenes.find((s) => s.id === f.sc);
  const fromScene = scene?.d?.[ro]?.[key];
  if (fromScene) return fromScene;
  return p.film[ro]?.[key] || '';
}

/** Whether every frame of the clip has the same note. */
const sameIn = (p: ClipProject, clip: ClipFrame[], ro: Role, key: string) =>
  clip.every((f) => noteOf(p, f, ro, key) === noteOf(p, clip[0]!, ro, key));

/** The notes that all frames of the clip share, as lines. The first frame gives the words. */
export function sharedLines(p: ClipProject, clip: ClipFrame[], ro: Role, skip = ''): string {
  return noteNames(ro)
    .filter((k) => k !== skip && sameIn(p, clip, ro, k))
    .map((k) => lineOf(k, noteOf(p, clip[0]!, ro, k)))
    .filter(Boolean)
    .join(' ');
}

/** The notes that one frame has and the others do not, as lines. */
export function ownLines(p: ClipProject, clip: ClipFrame[], f: ClipFrame, ro: Role, skip = ''): string {
  return noteNames(ro)
    .filter((k) => k !== skip && !sameIn(p, clip, ro, k))
    .map((k) => lineOf(k, noteOf(p, f, ro, k)))
    .filter(Boolean)
    .join(' ');
}
