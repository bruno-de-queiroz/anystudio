/* A person in the place: where the joints are in the room, how big the body is, and how tall an asset is */
import { clamp } from '../shared';
import { poseOf } from './library';
import { human } from './human';
import { limbs, HEAD_LIMB_INDEXES, type Limb } from './limbs';
import type { Figure, Joints, Vec3 } from './types';

/* The joints are in metres for a person of this height */
export const MODEL_HEIGHT = 1.7;

/* Children have bigger heads: below CHILD_HEAD_FROM the head grows by CHILD_HEAD_PER_METRE, at most CHILD_HEAD_MAX */
const CHILD_HEAD_FROM = 1.45;
const CHILD_HEAD_PER_METRE = 0.7;
const CHILD_HEAD_MAX = 0.45;

/* Height of a person taken from text: a child of this many years, or the height of an adult, or a baby or toddler */
const CHILD_HEIGHT_BASE = 0.77;
const CHILD_HEIGHT_PER_YEAR = 0.065;
const YEARS_OF_ADULT = 17;
const ADULT_HEIGHT = 1.7;
const CHILD_HEIGHT = 1.2;
const TODDLER_HEIGHT = 0.9;
const PROP_HEIGHT = 0.3;

/* How a place point becomes a point of the room: the figure is turned by its t (degrees) and moved by x, y, z */
export function placeFigure(p: Figure): (point: Vec3) => Vec3 {
  const k = p.h / MODEL_HEIGHT;
  const a = ((p.t || 0) * Math.PI) / 180;
  const s = Math.sin(a);
  const o = Math.cos(a);
  return ([x, y, z]) => [p.x + (x * o + z * s) * k, (p.y || 0) + y * k, p.z + (z * o - x * s) * k];
}

/* The joints of a figure in its own measures: its pose, or the joints it was given by hand */
export function jointsOf(p: Figure): Joints {
  if (!p.j) return poseOf(p.ps).joints;
  return human(p.j);
}

/* The head grows for a small person: 1 for a grown one, more for a child */
export function headScale(height: number): number {
  return 1 + clamp((CHILD_HEAD_FROM - height) * CHILD_HEAD_PER_METRE, 0, CHILD_HEAD_MAX);
}

/* The body of a figure in the room. Radii grow with the height, and the head grows again for children */
export function bodyLimbs(p: Figure): Limb[] {
  const place = placeFigure(p);
  const k = p.h / MODEL_HEIGHT;
  const big = headScale(p.h);
  return limbs(jointsOf(p)).map((limb, i) => ({
    from: place(limb.from),
    to: place(limb.to),
    radius: limb.radius * k * (HEAD_LIMB_INDEXES.includes(i) ? big : 1),
    shade: limb.shade,
  }));
}

/* An asset that can stand in the place. Its height comes from tall, or is read from its look and clothes */
export interface SizedAsset {
  tall?: number;
  t?: string;
  look?: string;
  wear?: string;
}

/* How tall an asset is. A height written in its look or clothes wins; a prop is 30 cm; a child or a baby is smaller */
export function tallOf(a: SizedAsset): number {
  if (a.tall) return a.tall;
  if (a.t === 'Prop') return PROP_HEIGHT;
  const text = `${a.look || ''} ${a.wear || ''}`.toLowerCase();
  const cm = text.match(/\b([6-9]\d|1\d\d|2[01]\d)\s?cm\b/);
  const m = text.match(/\b([12][.,]\d\d?)\s?m\b/);
  if (cm) return Number(cm[1]) / 100;
  if (m) return Number(m[1].replace(',', '.'));
  const years = text.match(/\b(\d{1,2})[ -]?(?:years?|yrs?)\b/);
  const grown = /\b(woman|man|mother|mom|mum|father|dad|adult|grand(ma|pa|mother|father))\b/.exec(text);
  if (years && Number(years[1]) < YEARS_OF_ADULT && !(grown && grown.index < (years.index ?? 0))) {
    return Number((CHILD_HEIGHT_BASE + CHILD_HEIGHT_PER_YEAR * Number(years[1])).toFixed(2));
  }
  if (!grown && /\b(toddler|baby)\b/.test(text)) return TODDLER_HEIGHT;
  if (!grown && /\b(child|kid|girl|boy)\b/.test(text)) return CHILD_HEIGHT;
  return ADULT_HEIGHT;
}

/* The width and weight of an asset, as words for the prompt. Weight is only words: it does not change the shape */
export function sizeWords(a: { wide?: number; kg?: number }): string {
  return (a.wide ? `, ${Math.round(a.wide * 1000) / 10} cm wide` : '') + (a.kg ? `, ${a.kg} kg` : '');
}
