/* The pictures that go to the picture node: the poses as drawn skeletons, the spots where something new belongs,
   and the empty place from the camera. Sizes are given by whoever asks */
import { drawSkeleton, jointsOf, lensOf, placeFigure, skeletonOf, JOINT, type SkeletonCanvas, type SkeletonFigure } from '../poses';
import type { Size } from '../shared';
import { atHome } from './camera';
import { context2d, layer, newCanvas } from './canvas';
import { cover, drawStage } from './draw';
import { castOf, hiddenBy, type Cast } from './facts';
import type { Resources } from './resources';
import { drawOne, type Spot } from './spots';
import type { StageScene } from './types';

/* 18 points per person in the picture, without those that the place hides */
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

/* the skeletons, and for the reference also the things, as big as they are in the picture */
export function poseMap(scene: StageScene, res: Resources, cast: Cast, W: number, H: number, things = false): HTMLCanvasElement {
  const [v, g] = layer(W, H);
  g.fillStyle = '#000';
  g.fillRect(0, 0, W, H);
  if (things) for (const q of [...cast.big, ...cast.small].sort((a, b) => b.z - a.z)) g.drawImage(drawOne(q, scene, res, W, H), 0, 0);
  drawLines(g, skeletonIn(scene, res, cast.P, W, H), lineWidthOf(W, H));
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
      /* room for a skirt between the legs */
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

/** The place from the camera with grey holes, without anybody. */
export function emptyView(scene: StageScene, res: Resources, W: number, H: number): HTMLCanvasElement {
  const v = newCanvas(W, H);
  if (!drawStage(v, scene, res, { empty: true })) throw new Error('The place could not be drawn from this camera.');
  return v;
}

/* The ControlNet look: the same lines as they are sent, over the dimmed place or alone */
export function drawPoseView(canvas: HTMLCanvasElement, scene: StageScene, res: Resources, texture = true, alone = false): void {
  const W = (canvas.width = scene.format.width);
  const H = (canvas.height = scene.format.height);
  const g = context2d(canvas);
  g.fillStyle = '#000';
  g.fillRect(0, 0, W, H);
  const place = scene.place;
  if (!place) return;
  if (!alone) {
    const p = newCanvas(W, H);
    const picture = res.picture(place.url);
    if (!texture || !picture || !atHome(scene, picture)) drawStage(p, { ...scene, who: {} }, res, { texture });
    else cover(context2d(p), picture, W, H);
    g.globalAlpha = 0.45;
    g.drawImage(p, 0, 0);
    g.globalAlpha = 1;
  }
  drawLines(g, skeletonIn(scene, res, castOf(scene, res, W, H).P, W, H), lineWidthOf(W, H));
}

/* the poses over the camera view, instead of the figures */
export function drawPoseOver(canvas: HTMLCanvasElement, scene: StageScene, res: Resources, texture: boolean): void {
  const v = newCanvas(1, 1);
  drawPoseView(v, scene, res, texture);
  context2d(canvas).drawImage(v, 0, 0, canvas.width, canvas.height);
}

export interface NodePictures {
  poses: HTMLCanvasElement;
  /** The poses and the things; the same as poses when there are no things. */
  map: HTMLCanvasElement;
  spots: HTMLCanvasElement;
  joints: SkeletonFigure[];
  cast: Cast;
}

/** Everything the picture node gets from the scene, once all of it is loaded. */
export async function nodePictures(scene: StageScene, res: Resources, size: Size): Promise<NodePictures> {
  await res.ready(scene);
  const { width: W, height: H } = size;
  const cast = castOf(scene, res, W, H);
  const poses = poseMap(scene, res, cast, W, H);
  return {
    poses,
    map: cast.P.length < cast.S.length ? poseMap(scene, res, cast, W, H, true) : poses,
    spots: spotsMask(scene, res, cast, W, H),
    joints: skeletonIn(scene, res, cast.P, W, H),
    cast,
  };
}

/* one person, seen once: a single view on grey. A sheet with several views makes models paint the person several times */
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
