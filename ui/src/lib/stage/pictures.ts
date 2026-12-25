import { drawSkeleton, jointsOf, lensOf, placeFigure, skeletonOf, JOINT, type SkeletonCanvas, type SkeletonFigure } from '../poses';
import type { Size } from '../shared';
import { atHome } from './camera';
import { context2d, layer, newCanvas } from './canvas';
import { drawDoll } from './doll';
import { sheetCut } from './sheet';
import { cover, drawStage } from './draw';
import { castOf, hiddenBy, type Cast } from './facts';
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

export function poseMap(scene: StageScene, res: Resources, cast: Cast, W: number, H: number): HTMLCanvasElement {
  const [v, g] = layer(W, H);
  g.fillStyle = '#000';
  g.fillRect(0, 0, W, H);
  drawLines(g, skeletonIn(scene, res, cast.P, W, H), lineWidthOf(W, H));
  return v;
}

function mirrored(picture: HTMLCanvasElement): HTMLCanvasElement {
  const [v, g] = layer(picture.width, picture.height);
  g.scale(-1, 1);
  g.drawImage(picture, -picture.width, 0);
  return v;
}

const BLUR = 0.027; // of a person's height: sharp ones are copied as paper dolls instead of painted

/* who and what is where: every person as a body in the look of their own picture */
async function castMap(scene: StageScene, res: Resources, cast: Cast, W: number, H: number): Promise<HTMLCanvasElement> {
  const [v, g] = layer(W, H);
  g.fillStyle = '#000';
  g.fillRect(0, 0, W, H);
  for (const q of cast.S) {
    if (!q.body) {
      g.drawImage(drawOne(q, scene, res, W, H), 0, 0);
      continue;
    }
    const seen = seenAs(scene.camera, q.p);
    const cut = sheetCut(await res.cutOutsLoaded(q.a.picture!), seen.view, seen.left);
    if (!cut) continue;
    const [v, x] = layer(W, H);
    drawDoll(x, lensOf(scene.camera, W, H), q.body, cut.flip ? mirrored(cut.picture) : cut.picture, cut.view, W, H);
    behind(x, q.z, scene, res, W, H);
    g.filter = `blur(${((BLUR * q.p.h * lensOf(scene.camera, W, H).scale) / q.z).toFixed(1)}px)`;
    g.drawImage(v, 0, 0);
    g.filter = 'none';
  }
  return v;
}

/* white where something new belongs: a little more than each body, for hair and clothes, without what the place has in front of it */
export function spotsMask(scene: StageScene, res: Resources, cast: Cast, W: number, H: number): HTMLCanvasElement {
  const e = lensOf(scene.camera, W, H);
  const [out, g] = layer(W, H);
  g.fillStyle = '#000';
  g.fillRect(0, 0, W, H);
  for (const q of cast.S) {
    const [v, x] = layer(W, H);
    x.lineCap = 'round';
    x.strokeStyle = x.fillStyle = '#fff';
    if (q.body) {
      const J = jointsOf(q.p).map(placeFigure(q.p));
      const skirt = (
        [
          [JOINT.rightKnee, JOINT.leftKnee],
          [JOINT.rightHip, JOINT.leftKnee],
          [JOINT.leftHip, JOINT.rightKnee],
        ] as const
      ).map(([i, k]) => [J[i]!, J[k]!, 0.05 * q.p.h] as const);
      for (const [A, B, r] of [...q.body, ...skirt]) {
        const p = e.toScreen(A);
        const s = e.toScreen(B);
        if (p[2] < 0.15 || s[2] < 0.15) continue;
        x.lineWidth = 2 * Math.max(((r * 1.45 + 0.05) * e.scale) / ((p[2] + s[2]) / 2), (r * e.scale) / ((p[2] + s[2]) / 2) + W / 80);
        x.beginPath();
        x.moveTo(p[0], p[1]);
        x.lineTo(s[0] + 0.1, s[1]);
        x.stroke();
      }
    } else {
      const m = Math.max(W / 90, 0.12 * Math.max(q.w, q.h));
      x.fillRect(q.x - m, q.y - m, q.w + 2 * m, q.h + 2 * m);
    }
    if (q.z > 0.8 && scene.place) {
      const [m, mg] = layer(W, H);
      if (res.drawMesh(mg, scene.place, scene.camera, W, H, { before: q.z - 0.25 })) {
        x.globalCompositeOperation = 'destination-out';
        x.drawImage(m, 0, 0);
      }
    }
    g.drawImage(v, 0, 0);
  }
  return out;
}

export function emptyView(scene: StageScene, res: Resources, W: number, H: number): HTMLCanvasElement {
  const v = newCanvas(W, H);
  if (!drawStage(v, scene, res, { empty: true })) throw new Error('The place could not be drawn from this camera.');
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

export interface NodePictures {
  poses: HTMLCanvasElement;
  map: HTMLCanvasElement;
  spots: HTMLCanvasElement;
  joints: SkeletonFigure[];
  cast: Cast;
}

export async function nodePictures(scene: StageScene, res: Resources, size: Size): Promise<NodePictures> {
  await res.ready(scene);
  const { width: W, height: H } = size;
  const cast = castOf(scene, res, W, H);
  return {
    poses: poseMap(scene, res, cast, W, H),
    map: await castMap(scene, res, cast, W, H),
    spots: spotsMask(scene, res, cast, W, H),
    joints: skeletonIn(scene, res, cast.P, W, H),
    cast,
  };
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
