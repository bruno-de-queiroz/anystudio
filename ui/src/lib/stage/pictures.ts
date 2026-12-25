import { drawSkeleton, lensOf, skeletonOf, type SkeletonCanvas, type SkeletonFigure } from '../poses';
import type { Size } from '../shared';
import { atHome } from './camera';
import { context2d, layer, newCanvas } from './canvas';
import { EMPTY } from './colours';
import { drawDoll, type DollView } from './doll';
import { faceLeft, sheetCut, trimEdge, type Pixels } from './sheet';
import { cover, drawStage } from './draw';
import { castOf, hiddenBy } from './facts';
import type { Resources } from './resources';
import { seenAs } from './seen';
import { behind, drawOne, type Spot } from './spots';
import type { StageScene } from './types';

export function skeletonIn(scene: StageScene, res: Resources, people: Spot[], W: number, H: number): SkeletonFigure[] {
  return skeletonOf(
    scene.camera,
    people.map((q) => ({ p: q.p, z: q.z })),
    W,
    H,
    (input) => hiddenBy(scene, res, input.p, W, H),
  );
}

export const lineWidthOf = (W: number, H: number): number => Math.max(2, Math.round(Math.min(W, H) / 184));

export function drawLines(g: CanvasRenderingContext2D, figures: SkeletonFigure[], thickness: number): void {
  drawSkeleton(g as SkeletonCanvas, figures, thickness);
}

const pixelsOf = (v: HTMLCanvasElement): Pixels => context2d(v).getImageData(0, 0, v.width, v.height);

export const personCut = (cuts: HTMLCanvasElement[], view: DollView, left: boolean) =>
  sheetCut(cuts, view, left, (front, side) => faceLeft(pixelsOf(front), pixelsOf(side)));

function forMap(picture: HTMLCanvasElement, flip: boolean): HTMLCanvasElement {
  const { width, height } = picture;
  const [v, g] = layer(width, height);
  if (flip) {
    g.translate(width, 0);
    g.scale(-1, 1);
  }
  g.drawImage(picture, 0, 0);
  const all = g.getImageData(0, 0, width, height);
  trimEdge(all);
  g.putImageData(all, 0, 0);
  return v;
}

export interface CastPicture {
  picture: HTMLCanvasElement;
  spots: HTMLCanvasElement; // white where somebody or something is
  faces: string[]; // whose face is seen
}

/* the place, or nothing, with everybody and everything of the view in the look of their own pictures */
export async function castPicture(scene: StageScene, res: Resources, { width: W, height: H }: Size, place?: HTMLImageElement): Promise<CastPicture> {
  await res.ready(scene);
  const cast = castOf(scene, res, W, H);
  const [picture, g] = layer(W, H);
  const faces: string[] = [];
  for (const q of cast.S) {
    if (!q.body) {
      g.drawImage(drawOne({ ...q, cut: q.cut && { ...q.cut, c: forMap(q.cut.c, false) } }, scene, res, W, H), 0, 0);
      continue;
    }
    const seen = seenAs(scene.camera, q.p);
    const cut = personCut(await res.cutOutsLoaded(q.a.picture!), seen.view, seen.left);
    if (!cut) continue;
    const [v, x] = layer(W, H);
    const face = drawDoll(x, lensOf(scene.camera, W, H), q.body, forMap(cut.picture, cut.flip), cut.view, q.p.h, W, H);
    behind(x, q.z, scene, res, W, H);
    g.drawImage(v, 0, 0);
    if (face > 0.6 && cut.view !== 'back') faces.push(q.a.name);
  }
  const [spots, s] = layer(W, H);
  s.drawImage(picture, 0, 0);
  s.globalCompositeOperation = 'source-in';
  s.fillStyle = '#fff';
  s.fillRect(0, 0, W, H);
  s.globalCompositeOperation = 'destination-over';
  s.fillStyle = '#000';
  s.fillRect(0, 0, W, H);
  if (place) {
    g.globalCompositeOperation = 'destination-over';
    cover(g, place, W, H);
  }
  return { picture, spots, faces };
}

export function emptyView(scene: StageScene, res: Resources, W: number, H: number): HTMLCanvasElement {
  const v = newCanvas(W, H);
  if (!drawStage(v, scene, res, { empty: true })) throw new Error('The place could not be drawn from this camera.');
  return v;
}

/* white where a view of the place has a hole */
export function holesOf(view: HTMLCanvasElement): HTMLCanvasElement {
  const [v, g] = layer(view.width, view.height);
  const all = pixelsOf(view) as ImageData;
  const d = all.data;
  const [r, green, b] = [1, 3, 5].map((i) => parseInt(EMPTY.slice(i, i + 2), 16)) as [number, number, number];
  for (let i = 0; i < d.length; i += 4) {
    d.fill(Math.abs(d[i]! - r) + Math.abs(d[i + 1]! - green) + Math.abs(d[i + 2]! - b) < 8 ? 255 : 0, i, i + 3);
  }
  g.putImageData(all, 0, 0);
  return v;
}

export function drawPoseView(canvas: HTMLCanvasElement, scene: StageScene, res: Resources, texture = true, alone = false): void {
  const W = (canvas.width = scene.format.width);
  const H = (canvas.height = scene.format.height);
  const g = context2d(canvas);
  g.fillStyle = '#000';
  g.fillRect(0, 0, W, H);
  const place = scene.place;
  if (!place && !scene.studio) return;
  if (!alone) {
    const p = newCanvas(W, H);
    const picture = place && res.picture(place.url);
    if (!texture || !picture || !atHome(scene, picture)) drawStage(p, { ...scene, who: {} }, res, { texture });
    else cover(context2d(p), picture, W, H);
    g.globalAlpha = 0.45;
    g.drawImage(p, 0, 0);
    g.globalAlpha = 1;
  }
  drawLines(g, skeletonIn(scene, res, castOf(scene, res, W, H).P, W, H), lineWidthOf(W, H));
}

export function drawPoseOver(canvas: HTMLCanvasElement, scene: StageScene, res: Resources, texture: boolean): void {
  if (!scene.place && !scene.studio) return;
  const v = newCanvas(1, 1);
  drawPoseView(v, scene, res, texture);
  context2d(canvas).drawImage(v, 0, 0, canvas.width, canvas.height);
}

/* only the head: from a whole person the model takes the pose too */
export function headPicture(cut: HTMLCanvasElement, flip: boolean): HTMLCanvasElement {
  const side = cut.height * 0.2;
  const [v, g] = layer(768, 768);
  g.fillStyle = '#ebebeb';
  g.fillRect(0, 0, 768, 768);
  g.imageSmoothingQuality = 'high';
  if (flip) {
    g.translate(768, 0);
    g.scale(-1, 1);
  }
  g.drawImage(cut, (cut.width - side) / 2, 0, side, side, 24, 24, 720, 744);
  return v;
}

export function onePicture(cut: HTMLCanvasElement, flip: boolean): HTMLCanvasElement {
  const k = 760 / cut.height;
  const [v, g] = layer(Math.round(cut.width * k) + 120, 880);
  g.fillStyle = '#ebebeb';
  g.fillRect(0, 0, v.width, v.height);
  g.imageSmoothingQuality = 'high';
  if (flip) {
    g.translate(v.width, 0);
    g.scale(-1, 1);
  }
  g.drawImage(cut, 60, 60, v.width - 120, 760);
  return v;
}
