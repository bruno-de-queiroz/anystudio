/* Words that more than one picture or clip prompt needs: how a sentence ends, how a list reads,
   how a person and a camera are described. Every prompt uses these, so a change of wording happens here once. */
import { tallOf } from '../poses/figure';

/** The size of a person or a thing, as the prompts say it. Null means: take it from the asset's tall, wide or kg. */
export interface SizeFacts {
  cm?: number | null;
  w?: number | null;
  kg?: number | null;
  tall?: number;
  wide?: number;
}

/** The height in metres: the size if it is set, else what the look and the clothes say. */
export { tallOf };

/** What a person or thing is, in its look and clothes. */
export interface Described extends SizeFacts {
  t: string;
  look?: string;
  wear?: string;
}

/** A sentence that ends with one full stop, as the prompts always wrote them. */
export const dot = (t: string | undefined): string => (t ? String(t).trim().replace(/[.\s]*$/, '.') : '');

/** "a, b and c". */
export const list = (items: string[]): string => items.join(', ').replace(/, ([^,]*)$/, ' and $1');

export const upFirst = (t: string): string => t.charAt(0).toUpperCase() + t.slice(1);

/** The clothes of a person as a part of a sentence: "wearing a grey coat". */
export const wearing = (wear: string): string => `wearing ${dot(wear).replace(/\.$/, '')}`;

/** A note on use, kept in front of the sentence it changes. Empty notes change nothing. */
export const withNote = (t: string, note: string): string =>
  note ? `${t.replace(/\.$/, '')}, except where this note says otherwise: ${dot(note)}` : t;

/** "a small girl", "an adult", "a man": the kind of person, from the words and the height. */
export function kindOf(a: { look?: string; wear?: string }, height: number): string {
  const t = `${a.look || ''} ${a.wear || ''}`.toLowerCase();
  const at = (r: RegExp) => {
    const m = r.exec(t);
    return m ? m.index : 1e9;
  };
  const w = at(/\b(woman|girl|female|she|her|lady|mother|mom|mum|wife|daughter|sister|grandma|grandmother)\b/);
  const m = at(/\b(man|boy|male|he|his|guy|father|dad|husband|son|brother|grandpa|grandfather)\b/);
  const small = height < 1.35;
  if (w === m) return small ? 'a small child' : 'an adult';
  if (w < m) return small ? 'a small girl' : 'a woman';
  return small ? 'a small boy' : 'a man';
}

/** The real size in words: "is 170 cm tall, is 40 cm wide and weighs 62 kg". */
export function sizeSay(a: SizeFacts): string {
  const cm = a.cm != null ? Number(a.cm) : Math.round((a.tall || 0) * 100);
  const w = a.w != null ? Number(a.w) : Math.round((a.wide || 0) * 1000) / 10;
  const kg = Number(a.kg ?? 0);
  const parts: string[] = [];
  if (cm > 0) parts.push(`is ${cm} cm tall`);
  if (w > 0) parts.push(`is ${w} cm wide`);
  if (kg > 0) parts.push(`weighs ${kg} kg`);
  return parts.length > 1 ? `${parts.slice(0, -1).join(', ')} and ${parts.at(-1)}` : parts[0] || '';
}

/** A reference picture in a prompt: how to use it, when the user wrote that. */
export interface UsedPicture {
  use: string;
}

/** "Take only this from <image1>: ..." for each picture, and "<imageN> shows more of the same ..." when it says nothing. */
export function takes(pictures: UsedPicture[], noun: string): string {
  return pictures
    .map((p, k) => (p.use.trim() ? `Take only this from <image${k + 1}>: ${dot(p.use)}` : k ? `<image${k + 1}> shows more of the same ${noun}.` : ''))
    .filter(Boolean)
    .join(' ');
}

/** True when the first picture is the whole thing, with nothing to take only one part from. */
export const isMain = (pictures: UsedPicture[]): boolean => pictures.length > 0 && !pictures[0]!.use.trim();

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
export function cameraWords(c: { yaw: number; pitch: number; dist?: number; lens: number; ty?: number }, aspect: number): string {
  const direction = DIRECTIONS[Math.floor(((((c.yaw % 360) + 360) % 360) + 22.5) / 45) % 8];
  const v = c.pitch;
  const angle = v < -15 ? 'low-angle shot' : v < 15 ? 'eye-level shot' : v < 45 ? 'elevated shot' : 'high-angle shot';
  let distance: string;
  if (c.ty != null) {
    const h = (Math.min(20.25, 36 / aspect) * (c.dist ?? NaN)) / c.lens;
    distance = h > 2.6 ? 'wide shot' : h > 1.4 ? 'full shot' : h > 0.7 ? 'medium shot' : 'close-up';
  } else {
    const z = ((c.lens / (c.dist ?? NaN) / 5.35 - 1) / 0.0875);
    distance = z < 2 ? 'wide shot' : z < 6 ? 'medium shot' : 'close-up';
  }
  return `${direction}, ${angle}, ${distance}`;
}
