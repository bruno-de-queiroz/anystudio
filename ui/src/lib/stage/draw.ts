/* The one view of the camera. A real place shows its picture on its 3D shape, or the bare shape like clay */
import { lensOf } from '../poses';
import { atHome } from './camera';
import { context2d } from './canvas';
import { DARK, EMPTY, GRIP_FILL } from './colours';
import { drawBackdrop } from './backdrop';
import { lightOf, WHITE } from './light';
import type { Resources } from './resources';
import { drawOne, gripsIn, spotsOf } from './spots';
import type { Camera, StageScene } from './types';

export interface DrawOptions {
  /** Off: the bare shapes of the place. */
  texture?: boolean;
  /** What the picture model gets: only the place, with grey holes. */
  empty?: boolean;
  /** Name tags and the grips of the chosen one, for the view that is worked in. */
  marks?: { selected: string };
}

export function cover(g: CanvasRenderingContext2D, picture: HTMLImageElement, W: number, H: number): void {
  const k = Math.max(W / picture.naturalWidth, H / picture.naturalHeight);
  const w = picture.naturalWidth * k;
  const h = picture.naturalHeight * k;
  g.drawImage(picture, (W - w) / 2, (H - h) / 2, w, h);
}

function tag(g: CanvasRenderingContext2D, W: number, text: string, x: number, y: number, on: boolean): void {
  g.font = `500 ${Math.round(W / 52)}px Inter,sans-serif`;
  const w = g.measureText(text).width + W / 60;
  x = Math.max(2, Math.min(W - w - 2, x - w / 2));
  y = Math.max(2, y - W / 36);
  g.fillStyle = on ? GRIP_FILL : '#17181bcc';
  g.beginPath();
  g.roundRect(x, y, w, W / 40, W / 160);
  g.fill();
  g.fillStyle = on ? DARK : '#f4f4f5';
  g.textBaseline = 'middle';
  g.fillText(text, x + W / 120, y + W / 78);
}

/* false: the shape of the place has not arrived yet */
export function drawStage(canvas: HTMLCanvasElement, scene: StageScene, res: Resources, o: DrawOptions = {}): boolean {
  const { place, camera } = scene;
  const W = canvas.width;
  const H = canvas.height;
  const g = context2d(canvas);
  const bare = !place || (o.texture === false && !o.empty);
  /* always the picture of the background itself, never what a model made of it */
  const loaded = place && !bare ? res.picture(place.url) : null;
  const home = loaded && atHome(scene, loaded) ? loaded : null;
  g.fillStyle = EMPTY;
  g.fillRect(0, 0, W, H);
  if (o.empty) return !!place && res.drawMesh(g, place, camera, W, H);
  let ok = true;
  if (home) cover(g, home, W, H);
  else {
    drawBackdrop(g, scene, bare, W, H);
    if (place) ok = res.drawMesh(g, place, camera, W, H, { over: true, bare });
  }
  const picture = home || (place && res.picture(place.url));
  const tone = picture && !bare ? lightOf(picture) : WHITE;
  for (const q of spotsOf(scene, res, W, H)) {
    g.drawImage(drawOne(q, scene, res, W, H, tone), 0, 0);
    if (o.marks && !scene.studio) tag(g, W, q.a.label ?? q.a.name, q.x + q.w / 2, q.y, o.marks.selected === q.a.name);
  }
  if (o.marks)
    for (const q of gripsIn(scene, o.marks.selected, W, H)) {
      g.beginPath();
      g.arc(q.x, q.y, W / 170, 0, 7);
      g.fillStyle = GRIP_FILL;
      g.fill();
      g.lineWidth = W / 600;
      g.strokeStyle = DARK;
      g.stroke();
    }
  return ok;
}

/* where the camera of the frame is, seen from somewhere else: its eye and the edges of its picture */
export function drawCameraOutline(canvas: HTMLCanvasElement, camera: Camera, from: Camera): void {
  const W = canvas.width;
  const H = canvas.height;
  const g = context2d(canvas);
  const C = lensOf(camera, W, H);
  const L = lensOf(from, W, H);
  const d = 0.55;
  const corner = (x: number, y: number) =>
    L.toScreen(
      C.eye.map(
        (n, i) => n + d * (C.forward[i]! + (C.right[i]! * x * W) / 2 / C.scale + (C.up[i]! * y * H) / 2 / C.scale),
      ) as [number, number, number],
    );
  const e = L.toScreen(C.eye);
  const q = [corner(-1, 1), corner(1, 1), corner(1, -1), corner(-1, -1)];
  const line = (a: number[], b: number[]) => {
    if (a[2]! < 0.1 || b[2]! < 0.1) return;
    g.moveTo(a[0]!, a[1]!);
    g.lineTo(b[0]!, b[1]!);
  };
  for (const [w, c] of [[W / 240, DARK], [W / 480, GRIP_FILL]] as const) {
    g.beginPath();
    q.forEach((a, i) => {
      line(e, a);
      line(a, q[(i + 1) % 4]!);
    });
    g.lineWidth = w;
    g.strokeStyle = c;
    g.stroke();
  }
}
