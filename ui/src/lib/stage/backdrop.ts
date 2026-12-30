import { lensOf, limbs, type Joints, type Vec3 } from '../poses';
import { layer } from './canvas';
import { GREY, limbColour, shade } from './colours';
import type { Camera, PlainGeo, ScenePlace, StageScene, Tone } from './types';

const STANDARD: PlainGeo = {
  box: { a: 0, x: [-400, 500], z: [-400, 650], h: 320 },
  blocks: [['window', -400, -400, 60, 280, -280, 80]],
};

type Face = [boolean, Vec3[], number];

export interface Blocked {
  j: number[][];
  k?: number;
}

/** What of a side is before the camera. far: how far ahead of it a point is. */
export const ahead = (side: Vec3[], far: (p: Vec3) => number): Vec3[] =>
  side.flatMap((a, i) => {
    const b = side[(i + 1) % side.length]!;
    const [from, to] = [far(a), far(b)];
    const seen = from > 0.1 ? [a] : [];
    if (from > 0.1 === to > 0.1) return seen;
    const t = (0.1 - from) / (to - from);
    return [...seen, a.map((x, j) => x + (b[j]! - x) * t) as Vec3];
  });

export function drawRoom(canvas: HTMLCanvasElement, cam: Camera, set: boolean, geo: PlainGeo | null, figures: Blocked[] = []): void {
  if (geo) set = false;
  const g = canvas.getContext('2d')!;
  const W = canvas.width;
  const H = canvas.height;
  const lens = lensOf({ ...cam, ty: cam.ty ?? 0.95 }, W, H);
  const k = lens.scale;
  const view = (q: Vec3): Vec3 => {
    const d: Vec3 = [q[0] - lens.eye[0], q[1] - lens.eye[1], q[2] - lens.eye[2]];
    const on = (a: Vec3) => d[0] * a[0] + d[1] * a[1] + d[2] * a[2];
    return [on(lens.right), on(lens.up), on(lens.forward)];
  };
  const pr = (v: Vec3): [number, number] => [W / 2 + (v[0] * k) / v[2], H / 2 - (v[1] * k) / v[2]];
  const poly = (q: Vec3[], colour: string, line?: string) => {
    const o = ahead(q.map(view), (v) => v[2]);
    if (o.length < 3) return;
    g.fillStyle = colour;
    g.strokeStyle = line || colour;
    g.lineWidth = line ? Math.max(1.5, W / 500) : 1;
    g.beginPath();
    o.map(pr).forEach((s) => g.lineTo(...s));
    g.closePath();
    g.fill();
    g.stroke();
  };
  const tone: Tone = geo?.tone || GREY;
  const room = geo?.box || (set ? STANDARD.box! : null);
  const parts = geo ? geo.blocks || [] : set ? STANDARD.blocks! : [];
  const s = Math.sin(((room?.a || 0) * Math.PI) / 180);
  const c = Math.cos(((room?.a || 0) * Math.PI) / 180);
  const at = (x: number, y: number, z: number): Vec3 => [(x * c + z * s) / 100, y / 100, (z * c - x * s) / 100];
  const e = lens.eye;
  const E: Vec3 = [(e[0] * c - e[2] * s) * 100, e[1] * 100, (e[0] * s + e[2] * c) * 100];
  const units: [number, () => void][] = [];
  g.fillStyle = '#d3d4d7';
  g.fillRect(0, 0, W, H);
  if (room) {
    const [x0, x1] = room.x;
    const [z0, z1] = room.z;
    const h = room.h;
    const seen = [E[2] > z0, E[0] < x1, E[2] < z1, E[0] > x0];
    const m = 200;
    const X0 = seen[3] ? x0 : E[0] - m;
    const X1 = seen[1] ? x1 : E[0] + m;
    const Z0 = seen[0] ? z0 : E[2] - m;
    const Z1 = seen[2] ? z1 : E[2] + m;
    const C: [number, number][] = [
      [X0, Z0],
      [X1, Z0],
      [X1, Z1],
      [X0, Z1],
    ];
    const loop = room.loop ?? [];
    if (loop.length) {
      if (E[1] < h) poly(loop.map(([x, z]) => at(x, h, z)), tone.top);
      poly(loop.map(([x, z]) => at(x, 0, z)), tone.floor);
      loop
        .map(([x, z], i) => ({ x, z, i, to: loop[(i + 1) % loop.length]! }))
        .filter(({ x, z, to: [a, b] }) => (z - b) * (E[0] - x) + (a - x) * (E[2] - z) > 0)
        .sort((p, q) => Math.hypot(q.x + q.to[0] - 2 * E[0], q.z + q.to[1] - 2 * E[2]) - Math.hypot(p.x + p.to[0] - 2 * E[0], p.z + p.to[1] - 2 * E[2]))
        .forEach(({ x, z, i, to: [a, b] }) => poly([at(x, 0, z), at(a, 0, b), at(a, h, b), at(x, h, z)], tone.walls[i % 4]!));
    } else if (!room.open && !room.ball) {
      if (E[1] < h) poly(C.map(([x, z]) => at(x, h, z)), tone.top);
      C.forEach(([x, z], i) => {
        const [a, b] = C[(i + 1) % 4]!;
        if (seen[i]) poly([at(x, 0, z), at(a, 0, b), at(a, h, b), at(x, h, z)], tone.walls[i]!);
      });
    }
    if (!loop.length) poly(C.map(([x, z]) => at(x, 0, z)), tone.floor);
    for (const [kind, a0, a1, y0, y1, b0, b1] of parts) {
      if (kind === 'furniture') {
        const faces: Face[] = [
          [E[0] > a1, [[a1, y0, b0], [a1, y0, b1], [a1, y1, b1], [a1, y1, b0]], 0.86],
          [E[0] < a0, [[a0, y0, b0], [a0, y0, b1], [a0, y1, b1], [a0, y1, b0]], 0.78],
          [E[2] > b1, [[a0, y0, b1], [a1, y0, b1], [a1, y1, b1], [a0, y1, b1]], 0.7],
          [E[2] < b0, [[a0, y0, b0], [a1, y0, b0], [a1, y1, b0], [a0, y1, b0]], 0.64],
          [E[1] > y1, [[a0, y1, b0], [a1, y1, b0], [a1, y1, b1], [a0, y1, b1]], 1.25],
          [E[1] < y0, [[a0, y0, b0], [a1, y0, b0], [a1, y0, b1], [a0, y0, b1]], 0.5],
        ];
        units.push([
          view(at((a0 + a1) / 2, (y0 + y1) / 2, (b0 + b1) / 2))[2],
          () => faces.forEach(([on, q, t]) => on && poly(q.map((p) => at(...p)), shade(GREY.block, t))),
        ]);
        continue;
      }
      const X = a0 === a1;
      const i = X ? (a0 === x0 ? 3 : 1) : b0 === z0 ? 0 : 2;
      if (!seen[i]) continue;
      const q = (u: number, y: number) => (X ? at(a0, y, u) : at(u, y, b0));
      const u0 = X ? b0 : a0;
      const u1 = X ? b1 : a1;
      const pane = (a: number, b: number, l: number, top: number, colour: string, line?: string) =>
        poly([q(a, l), q(b, l), q(b, top), q(a, top)], colour, line);
      if (kind !== 'window') pane(u0, u1, y0, y1, GREY[kind], GREY.bar);
      else {
        const bar = Math.min(9, (u1 - u0) * 0.06, (y1 - y0) * 0.06);
        const uc = (u0 + u1) / 2;
        const yc = (y0 + y1) / 2;
        pane(u0, u1, y0, y1, GREY.bar);
        for (const [a, b] of [[u0 + bar, uc - bar / 2], [uc + bar / 2, u1 - bar]] as const)
          for (const [l, t] of [[y0 + bar, yc - bar / 2], [yc + bar / 2, y1 - bar]] as const) pane(a, b, l, t, GREY.window);
      }
    }
  } else {
    poly([[-9, 0, -9], [9, 0, -9], [9, 0, 9], [-9, 0, 9]], GREY.floor);
    for (let i = -9; i <= 9; i += 1.5) {
      poly([[i, 0.005, -9], [i + 0.03, 0.005, -9], [i + 0.03, 0.005, 9], [i, 0.005, 9]], GREY.top);
      poly([[-9, 0.005, i], [9, 0.005, i], [9, 0.005, i + 0.03], [-9, 0.005, i + 0.03]], GREY.top);
    }
  }
  figures.forEach((figure, order) => {
    for (const l of limbs(figure.j as unknown as Joints)) {
      const a = view(l.from);
      const b = view(l.to);
      if (a[2] <= 0.2 || b[2] <= 0.2) continue;
      const depth = (a[2] + b[2]) / 2;
      units.push([
        depth,
        () => {
          g.strokeStyle = limbColour(order, l.shade);
          g.lineCap = 'round';
          g.lineWidth = (2 * l.radius * (figure.k || 1) * k) / depth;
          g.beginPath();
          g.moveTo(...pr(a));
          g.lineTo(pr(b)[0] + 0.01, pr(b)[1]);
          g.stroke();
        },
      ]);
    }
  });
  units.sort((a, b) => b[0] - a[0]).forEach((u) => u[1]());
  g.lineWidth = 1;
}

export function toneOf(place: ScenePlace, bare: boolean): Tone {
  const [floor, wall, top] = (place.geo.box?.c || ['8a8a8a', 'a0a0a0', '909090']).map((c) => '#' + c) as [string, string, string];
  return bare
    ? { floor: '#b6b7ba', top: '#5b5c60', walls: ['#97989d', '#85868b', '#8b8c91', '#9fa0a5'] }
    : { floor, top, walls: [1, 0.93, 1.05, 0.97].map((k) => shade(wall, k)) };
}

export function drawBackdrop(g: CanvasRenderingContext2D, scene: StageScene, bare: boolean, W: number, H: number): void {
  const [v] = layer(W, H);
  const geo: PlainGeo | undefined = scene.place ? { box: scene.place.geo.box, tone: toneOf(scene.place, bare) } : scene.geo;
  drawRoom(v, scene.camera, !!geo || !!scene.standardSet, geo?.box ? geo : null);
  g.drawImage(v, 0, 0);
}
