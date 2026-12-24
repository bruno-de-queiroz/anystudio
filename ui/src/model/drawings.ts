export interface Mark {
  id: string;
  c: string;
  s: [number, number][][];
  note: string;
}

export interface Drawing {
  id: string;
  img: string;
  marks: Mark[];
}

type Point = [number, number];

export const points = (m: Mark): Point[] => m.s.flat();

export function box(m: Mark): [number, number, number, number] {
  const all = points(m);
  const xs = all.map((p) => p[0]);
  const ys = all.map((p) => p[1]);
  return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
}

export function guess(m: Mark): string {
  const first = m.s[0]!;
  const [a, b] = [first[0]!, first.at(-1)!];
  const [dx, dy] = [b[0] - a[0], b[1] - a[1]];
  const [x0, , x1] = box(m);
  const side = (x0 + x1) / 2 < 0.36 ? 'on the left' : (x0 + x1) / 2 > 0.64 ? 'on the right' : 'in the middle';
  if (Math.hypot(dx, dy) < 0.1) return `Look at this area ${side}`;
  return `Movement ${Math.abs(dx) > Math.abs(dy) ? (dx < 0 ? 'to the left' : 'to the right') : dy < 0 ? 'away from camera' : 'toward camera'}`;
}

const says = (drawings: Drawing[]) =>
  drawings
    .flatMap((d) => d.marks)
    .map((m) => (m.note || guess(m)).trim().replace(/[.\s]*$/, '.'))
    .join(' ');

/** What the drawings on the current picture ask for. Those on an earlier picture count no more. */
export const drawnWords = (f: { img?: string; says?: string; dws?: Drawing[] }): string =>
  f.dws ? says(f.dws.filter((d) => d.img === f.img)) : (f.says ?? '');
