import { lensOf } from '../poses';
import { atHome } from './camera';
import { context2d } from './canvas';
import { DARK, EMPTY, GRIP_FILL } from './colours';
import { drawBackdrop } from './backdrop';
import { lightOf, WHITE } from './light';
import type { Resources } from './resources';
import { behind, drawOne, gripsIn, spotsOf } from './spots';
import { inPanorama, propCards } from './roomProps';
import type { Camera, ScenePlace, StageScene } from './types';
import { viewAhead } from './walls';

export interface DrawOptions {
  texture?: boolean;
  empty?: boolean;
  sizes?: boolean;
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

const metres = (m: number) => `${m.toFixed(2)} m`;

export function drawSizes(g: CanvasRenderingContext2D, scene: StageScene, W: number, H: number): void {
  const lens = lensOf(scene.camera, W, H);
  const tags: [number, number, number][] = [];
  for (const [name, x, z, height] of scene.place?.geo.sizes ?? []) {
    const [foot, top] = [lens.toScreen([x, 0, z]), lens.toScreen([x, height, z])];
    if (foot[2] < 0.1 || top[2] < 0.1) continue;
    g.beginPath();
    for (const [px, py] of [foot, top]) {
      g.moveTo(px - W / 160, py);
      g.lineTo(px + W / 160, py);
    }
    g.moveTo(foot[0], foot[1]);
    g.lineTo(top[0], top[1]);
    g.lineWidth = W / 400;
    g.strokeStyle = GRIP_FILL;
    g.stroke();
    const text = `${name} ${metres(height)}`;
    const wide = text.length * (W / 95) + W / 60;
    let y = top[1];
    while (tags.some(([ox, oy, other]) => Math.abs(ox - top[0]) < (wide + other) / 2 && Math.abs(oy - y) < W / 38)) y -= W / 38;
    tags.push([top[0], y, wide]);
    tag(g, W, text, top[0], y, false);
  }
}

/** The place with its props where they are while somebody drags one. */
const asHeld = (place: ScenePlace, who: StageScene['who']): ScenePlace => ({ ...place, props: place.props?.map((prop) => ({ ...prop, ...who[prop.asset], h: prop.h })) });

export function drawStage(canvas: HTMLCanvasElement, scene: StageScene, res: Resources, o: DrawOptions = {}): boolean {
  const { place, camera } = scene;
  const W = canvas.width;
  const H = canvas.height;
  const g = context2d(canvas);
  const bare = !place || (o.texture === false && !o.empty);
  /* always the picture of the background itself, never what a model made of it */
  const loaded = place && !bare ? res.picture(place.url) : null;
  const { cards, gone } = place && !bare && !o.empty ? propCards(asHeld(place, scene.who), res, camera, W, H) : { cards: [], gone: [] };
  const home = loaded && !gone.length && atHome(scene, loaded) ? loaded : null;
  g.fillStyle = EMPTY;
  g.fillRect(0, 0, W, H);
  const whole = place?.pano && !bare ? res.picture(place.url) : null; // its walls are behind what is stretched too far
  const clean = whole ? { clean: whole.naturalWidth / whole.naturalHeight } : {};
  if (o.empty) return !!place && res.drawMesh(g, place, camera, W, H, clean);
  const flat = !!place && !bare && inPanorama(place, res);
  let ok = true;
  if (home) cover(g, home, W, H);
  else {
    drawBackdrop(g, scene, bare, W, H);
    if (place && !bare) res.drawWalls(g, place, camera, W, H);
    if (place && !flat) ok = res.drawMesh(g, place, camera, W, H, { over: true, bare, gone, ...clean });
    const view = place?.pano && !bare && !flat && viewAhead(place.geo.box!, place.cam, place.views ?? [], camera, W / H);
    if (view) res.drawView(g, place, view, camera, W, H);
  }
  for (const { picture, z } of cards) {
    if (!flat) behind(context2d(picture), z, scene, res, W, H, gone);
    g.drawImage(picture, 0, 0);
  }
  if (place && scene.laid && !bare) res.drawLaid(g, place, scene.laid, camera, W, H);
  const picture = home || (place && res.picture(place.url));
  const tone = picture && !bare ? lightOf(picture) : WHITE;
  for (const q of spotsOf(scene, res, W, H)) {
    if (bare || !place?.props?.some((prop) => prop.asset === q.a.name)) g.drawImage(drawOne(q, flat ? { ...scene, place: null } : scene, res, W, H, tone), 0, 0);
    if (o.marks && !scene.studio && !scene.fixed) tag(g, W, `${q.a.label ?? q.a.name}${o.sizes ? ` ${metres(scene.who[q.a.name]!.h)}` : ''}`, q.x + q.w / 2, q.y, o.marks.selected === q.a.name);
  }
  if (o.sizes) drawSizes(g, scene, W, H);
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
