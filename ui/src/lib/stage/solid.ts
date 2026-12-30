import { dot, normalise, type Lens, type Vec3 } from '../poses';

/* the shape of a prop, 1 high, as solid.py measured it on its sheet. x goes across it, z to its front */
export interface Solid {
  shape: string; // two pictures with its sides one below the other: where each point is, and how it looks
  look: string;
  wide: number;
  deep: number;
  flat?: boolean; // it lies on the floor, and is 1 long and not 1 high
  full: number; // how much of its outline from the front it fills
  sides: SolidSide[];
  weak?: boolean; // its sheet does not show the same thing in every view
  by?: [wide: number, deep: number]; // how much wider and deeper it stands somewhere than its sheet shows it
}

export interface SolidSide {
  row: number;
  eye: Vec3; // from where it is seen
  straight?: boolean; // it shows one face only
  mirrored?: boolean;
}

export interface Surface {
  points: Float32Array; // x, y, z and where it is in the look
  index: Uint16Array;
  whole: number; // so many of the index hold together. The others go from one part to what is behind it, over what the side does not show
}

const TORN = 6; // times as far apart as two points usually are: something else is behind
const APART = 0.4; // of its height
const STRAIGHT = 45; // degrees. Two corners together show more of a thing

/** The points of one side, in squares that hold together. */
export function surfaceOf({ data, width, height }: Pick<ImageData, 'data' | 'width' | 'height'>, rows: number, { row, mirrored }: SolidSide): Surface {
  const [w, h] = [width / 3, height / rows];
  const points = new Float32Array(w * h * 5);
  const there = new Uint8Array(w * h);
  for (let i = 0; i < w * h; i++) {
    const [x, y] = [i % w, Math.floor(i / w)];
    const at = (k: number) => ((row * h + y) * width + x + k * w) * 4;
    there[i] = data[at(0) + 2]! > 127 ? 1 : 0;
    const p = [0, 1, 2].map((k) => (data[at(k)]! * 256 + data[at(k) + 1]! - 32768) / 1000);
    points.set([mirrored ? -p[0]! : p[0]!, p[1]!, p[2]!, (x + 0.5) / w, (row + (y + 0.5) / h) / rows], i * 5);
  }
  const apart = (i: number, j: number) => Math.hypot(...[0, 1, 2].map((k) => points[i * 5 + k]! - points[j * 5 + k]!));
  const near = (TORN * 1.4) / h;
  const level = (i: number) => [i, i + 1].every((k) => Math.abs(points[k * 5 + 1]! - points[(k + w) * 5 + 1]!) < near / 2) && [i, i + w].every((k) => apart(k, k + 1) < near); // a seat that is seen from low down
  const [index, torn]: [number[], number[]] = [[], []];
  for (let y = 0; y < h - 1; y++)
    for (let x = 0; x < w - 1; x++) {
      const i = y * w + x;
      const all = [i, i + 1, i + w, i + w + 1] as const;
      if (!all.every((k) => there[k])) continue;
      const far = Math.max(apart(i, i + w + 1), apart(i + 1, i + w));
      const holds = far < near || (far < APART && level(i));
      if (holds || far < APART) (holds ? index : torn).push(i, i + 1, i + w, i + w + 1, i + w, i + 1);
    }
  return { points, index: new Uint16Array([...index, ...torn]), whole: index.length };
}

/** What a mask covers when the gaps in it that are no wider than twice r are closed. */
export function closedGaps(mask: Uint8Array, w: number, h: number, r: number): Uint8Array {
  const spread = (from: Uint8Array, value: number) =>
    [1, w].reduce((a, step) => {
      const [across, along] = step === 1 ? [w, h] : [h, w];
      const out = a.slice();
      for (let line = 0; line < along; line++)
        for (let i = 0, near = -Infinity, at = line * (step === 1 ? w : 1); i < across; i++) {
          if (a[at + i * step] === value) for (let k = Math.max(near + 1, i - r, 0), end = Math.min(across - 1, i + r); k <= end; k++) out[at + (near = k) * step] = value;
        }
      return out;
    }, from);
  return spread(spread(mask, 1), 0);
}

/** The sides that show what is seen from there, the best one first. */
export function sidesTo(sides: SolidSide[], [x, y, z]: Vec3): SolidSide[] {
  const to = normalise([x, y - 0.5, z]);
  const off = (s: SolidSide) => (Math.acos(Math.min(1, dot(normalise(s.eye), to))) * 180) / Math.PI + (s.straight ? STRAIGHT : 0);
  const [first, ...others] = [...sides].sort((a, b) => off(a) - off(b));
  return [first!, ...others.filter((s) => !s.straight === !first!.straight && dot(s.eye, to) > 0)];
}

/** The same camera, as a thing that is turned and stands there has it around itself. The last one: how much wider and deeper it is than on its sheet. */
export function lensAt(lens: Lens, [x, y, z]: Vec3, turned: number, tall: number, [wide, deep] = [1, 1]): Pick<Lens, 'eye' | 'right' | 'up' | 'forward' | 'scale'> {
  const [s, c] = [Math.sin((turned * Math.PI) / 180), Math.cos((turned * Math.PI) / 180)];
  const into = ([a, b, d]: Vec3): Vec3 => [a * c - d * s, b, a * s + d * c];
  const eye = into([lens.eye[0] - x, lens.eye[1] - y, lens.eye[2] - z]).map((v, i) => v / tall / [wide, 1, deep][i]!) as Vec3;
  const [right, up, forward] = [lens.right, lens.up, lens.forward].map(into).map(([a, b, d]): Vec3 => [a * wide, b, d * deep]) as [Vec3, Vec3, Vec3];
  return { eye, right, up, forward, scale: lens.scale };
}
