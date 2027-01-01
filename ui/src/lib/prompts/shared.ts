import { tallOf } from '../poses/figure';

export interface SizeFacts {
  cm?: number | null;
  w?: number | null;
  kg?: number | null;
  tall?: number;
  wide?: number;
}

export { tallOf };

export interface Described extends SizeFacts {
  t: string;
  look?: string;
  wear?: string;
}

export const dot = (t: string | undefined): string => (t ? String(t).trim().replace(/[.\s]*$/, '.') : '');

export const list = (items: string[]): string => items.join(', ').replace(/, ([^,]*)$/, ' and $1');

export const upFirst = (t: string): string => t.charAt(0).toUpperCase() + t.slice(1);

export const wearing = (wear: string): string => `wearing ${dot(wear).replace(/\.$/, '')}`;

export const withNote = (t: string, note: string): string =>
  note ? `${t.replace(/\.$/, '')}, except where this note says otherwise: ${dot(note)}` : t;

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

/** A rug has one side, and no height. */
/** On light paper the outline of a white thing is lost. */
export const isWhite = (name: string): boolean => /\b(white|cream|ivory)\b/i.test(name);

export const liesFlat = (name: string): boolean => /\b(rug|carpet|mat|doormat)\b/i.test(name);

export const hasFlue = (name: string): boolean => /\b(stove|oven|boiler|furnace|heater)\b/i.test(name);

export const hangs = (name: string): boolean => /\b(picture|painting|portrait|photo|photograph|poster|mirror|calendar|wall clock)\b/i.test(name);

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

export interface UsedPicture {
  use: string;
}

export function takes(pictures: UsedPicture[], noun: string): string {
  return pictures
    .map((p, k) => (p.use.trim() ? `Take only this from <image${k + 1}>: ${dot(p.use)}` : k ? `<image${k + 1}> shows more of the same ${noun}.` : ''))
    .filter(Boolean)
    .join(' ');
}

export const isMain = (pictures: UsedPicture[]): boolean => pictures.length > 0 && !pictures[0]!.use.trim();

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
