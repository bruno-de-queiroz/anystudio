import type { Mark } from '../../model';

export const INK: Record<string, string> = { red: '#ff5b4a', yellow: '#ffd23f', green: '#4fd37a', blue: '#4db5ff', white: '#ffffff' };

type Point = [number, number];

export function path(q: Point[]): string {
  if (q.length < 3) return `M${q.map((p) => p.join(' ')).join('L')}`;
  let d = `M${q[0]!.join(' ')}`;
  for (let i = 1; i < q.length - 1; i++) {
    const [a, b] = [q[i]!, q[i + 1]!];
    d += `Q${a.join(' ')} ${(a[0] + b[0]) / 2} ${(a[1] + b[1]) / 2}`;
  }
  return `${d}L${q.at(-1)!.join(' ')}`;
}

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
