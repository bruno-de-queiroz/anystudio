/* The geometry of the drawings on a picture. Points are 0 to 1 across and down. */
import type { Drawing, Mark } from './data';

export const INK: Record<string, string> = { red: '#ff5b4a', yellow: '#ffd23f', green: '#4fd37a', blue: '#4db5ff', white: '#ffffff' };

type Point = [number, number];

export const points = (m: Mark): Point[] => m.s.flat();

export function box(m: Mark): [number, number, number, number] {
  const all = points(m);
  const xs = all.map((p) => p[0]);
  const ys = all.map((p) => p[1]);
  return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
}

/** A smooth path through the points. */
export function path(q: Point[]): string {
  if (q.length < 3) return `M${q.map((p) => p.join(' ')).join('L')}`;
  let d = `M${q[0]!.join(' ')}`;
  for (let i = 1; i < q.length - 1; i++) {
    const [a, b] = [q[i]!, q[i + 1]!];
    d += `Q${a.join(' ')} ${(a[0] + b[0]) / 2} ${(a[1] + b[1]) / 2}`;
  }
  return `${d}L${q.at(-1)!.join(' ')}`;
}

/** Stands in for reading a drawing that was left without a note. */
export function guess(m: Mark): string {
  const first = m.s[0]!;
  const [a, b] = [first[0]!, first.at(-1)!];
  const [dx, dy] = [b[0] - a[0], b[1] - a[1]];
  const [x0, , x1] = box(m);
  const side = (x0 + x1) / 2 < 0.36 ? 'on the left' : (x0 + x1) / 2 > 0.64 ? 'on the right' : 'in the middle';
  if (Math.hypot(dx, dy) < 0.1) return `Look at this area ${side}`;
  return `Movement ${Math.abs(dx) > Math.abs(dy) ? (dx < 0 ? 'to the left' : 'to the right') : dy < 0 ? 'away from camera' : 'toward camera'}`;
}

/** What the models are told about all drawings. */
export const says = (drawings: Drawing[]) =>
  drawings
    .flatMap((d) => d.marks)
    .map((m) => (m.note || guess(m)).trim().replace(/[.\s]*$/, '.'))
    .join(' ');

/** The drawing near this point. `aspect` is width over height. */
export function hit(marks: Mark[], p: Point, aspect: number): Mark | null {
  let best: Mark | null = null;
  let near = 0.028;
  for (const m of marks)
    for (const q of m.s)
      q.forEach((a, i) => {
        const b = q[i + 1] ?? a;
        const vx = b[0] - a[0];
        const vy = (b[1] - a[1]) / aspect;
        const l = vx * vx + vy * vy;
        const t = l ? Math.max(0, Math.min(1, ((p[0] - a[0]) * vx + ((p[1] - a[1]) / aspect) * vy) / l)) : 0;
        const e = Math.hypot(p[0] - a[0] - vx * t, (p[1] - a[1]) / aspect - vy * t);
        if (e < near) {
          near = e;
          best = m;
        }
      });
  return best;
}
