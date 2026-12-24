/* The camera of a character that is being made: a plain studio with one person in it, who is posed like in a
   frame. A sheet shows the pose from several sides */
import { headOf, jointsOf, lensOf, placeFigure, turnHead, JOINT } from '../poses';
import { viewSize } from './camera';
import { context2d, layer } from './canvas';
import { bodyOf, drawBody } from './figures';
import { drawLines, lineWidthOf, skeletonIn } from './pictures';
import type { Resources } from './resources';
import { spotsOf, type Spot } from './spots';
import type { Camera, StageFigure, StageScene } from './types';

export const ME = '@me';

/* one picture, a turntable of six views, or a grid of eight portraits */
export type TurnMode = '' | 'body' | 'face';

export interface StudioInput {
  height: number; // of the person, in metres
  /** The person and the camera as they were when the picture was made. */
  made?: { cam: Camera; who: StageFigure };
  view?: string; // the name of the view that is made: "The face", "The back"
  faces?: boolean; // a grid of faces
}

const START: Record<string, Partial<StageFigure>> = { 'The back': { t: 180 }, 'The side': { t: -90 }, Sitting: { ps: 'sit' } };

/** Where the camera of the studio stands at first. */
export function studioHome({ height: h, view, faces }: StudioInput): Camera {
  const near = !!view && (view === 'The face' || !!faces);
  return {
    yaw: 0,
    pitch: near ? 0 : 3,
    lens: near ? 85 : 35,
    dist: +(h * (faces ? 1.55 : near ? 1.2 : 2.12)).toFixed(2),
    ty: +(h * (faces ? 0.89 : near ? 0.92 : 0.5)).toFixed(2),
    tx: 0,
    tz: 0,
  };
}

export function studioScene(input: StudioInput): StageScene {
  const { height, made, view } = input;
  const me: StageFigure = made
    ? { ...structuredClone(made.who), h: height }
    : { x: 0, z: 0, y: 0, t: 0, h: height, ps: 'stand', ...START[view ?? ''] };
  return {
    place: null,
    studio: true,
    camera: { ...(made ? made.cam : studioHome(input)) },
    format: { width: 1344, height: 768 },
    cast: [{ name: ME, kind: 'Character' }],
    who: { [ME]: me },
  };
}

/* the person turns: six views of the whole body, or eight portraits, the last two with the chin up and down */
const SIDES = { body: [0, 40, 90, 180, -90, -40], face: [0, 40, 90, 180, -40, -90, 0, 0] };

export interface Doll {
  own: StageScene;
  spot: Spot;
  k: number; // how much it is made larger or smaller
  dx: number;
  dy: number;
  box: [number, number, number, number];
}

/* the figures as the picture model gets them: each in its own part of the picture, as large as fits, or as the camera cuts it */
export function dollsOf(scene: StageScene, mode: TurnMode, res: Resources, W: number, H: number): { rows: number; dolls: Doll[] } | null {
  const p = scene.who[ME]!;
  if (!mode) {
    const spot = spotsOf(scene, res, W, H)[0];
    return spot?.w ? { rows: 1, dolls: [{ own: scene, spot, k: 1, dx: 0, dy: 0, box: [0, 0, W, H] }] } : null;
  }
  const camera = { ...scene.camera, tx: p.x, tz: p.z };
  const L = lensOf(camera, W, H);
  const to = (Math.atan2(L.eye[0] - p.x, L.eye[2] - p.z) * 180) / Math.PI;
  const views = SIDES[mode].map((d, i) => {
    const q: StageFigure = { ...p, t: to - d };
    if (i > 5) {
      const J = jointsOf(p);
      const h = headOf(J);
      q.j = turnHead(J, h.az, h.el + (i === 6 ? 16 : -16));
    }
    const own: StageScene = { ...scene, camera, who: { [ME]: q } };
    return { own, spot: spotsOf(own, res, W, H)[0] };
  });
  if (views.some((v) => !v.spot?.w)) return null;
  const all = views as { own: StageScene; spot: Spot }[];
  const top = Math.min(...all.map((v) => v.spot.y));
  const low = Math.max(...all.map((v) => v.spot.y + v.spot.h));
  const wide = Math.max(...all.map((v) => v.spot.w));
  const fit = (n: number) => Math.min((((W * n) / 6) * (n > 1 ? 0.9 : 0.98)) / wide, ((H / n) * (n > 1 ? 0.84 : 0.88)) / (low - top));
  const rows = mode === 'face' || fit(2) > fit(1) * 1.1 ? 2 : 1;
  const cols = all.length / rows;
  const cw = W / cols;
  const ch = H / rows;
  const k = mode === 'face' ? 1 / rows : fit(rows);
  const dolls = all.map((v, i): Doll => {
    const x = cw * (i % cols);
    const y = ch * Math.floor(i / cols);
    const q = v.own.who[ME]!;
    const J = jointsOf(q);
    const head = [JOINT.nose, JOINT.neck].map((n) => L.toScreen(placeFigure(q)(J[n]!))[0]) as [number, number];
    const mid = mode === 'face' ? (head[0] + head[1]) / 2 : v.spot.x + v.spot.w / 2;
    return { ...v, k, dx: x + cw / 2 - mid * k, dy: mode === 'face' ? y : y + ch / 2 - ((top + low) / 2) * k, box: [x, y, cw, ch] };
  });
  return { rows, dolls };
}

function drawDolls(g: CanvasRenderingContext2D, dolls: Doll[], res: Resources, W: number, H: number, bodies: boolean): void {
  const t = lineWidthOf(W, H);
  for (const { own, spot, k, dx, dy, box } of dolls) {
    g.save();
    g.beginPath();
    g.rect(...box);
    g.clip();
    g.transform(k, 0, 0, k, dx, dy);
    if (bodies) drawBody(g, lensOf(own.camera, W, H), bodyOf(spot.p, 0), W, H);
    drawLines(g, skeletonIn(own, res, [spot], W, H), t / k);
    g.restore();
  }
}

/** The small picture of all views beside the camera. */
export function drawTurntable(canvas: HTMLCanvasElement, scene: StageScene, mode: TurnMode, res: Resources): void {
  const g = context2d(canvas);
  const W = canvas.width;
  const H = canvas.height;
  const got = dollsOf(scene, mode, res, W, H);
  g.fillStyle = '#d9d9d9';
  g.fillRect(0, 0, W, H);
  if (got) drawDolls(g, got.dolls, res, W, H, true);
}

/** The pose as a picture of skeletons, for the picture node. */
export function studioPose(scene: StageScene, mode: TurnMode, res: Resources, W: number, H: number): { canvas: HTMLCanvasElement; rows: number } {
  const got = dollsOf(scene, mode, res, W, H);
  if (!got) throw new Error('Nobody is seen from this camera. Reset the camera.');
  const [canvas, g] = layer(W, H);
  g.fillStyle = '#000';
  g.fillRect(0, 0, W, H);
  drawDolls(g, got.dolls, res, W, H, false);
  return { canvas, rows: got.rows };
}

/** The lines over the figure in the studio view. */
export function drawStudioLines(canvas: HTMLCanvasElement, scene: StageScene, res: Resources): void {
  const size = viewSize(scene, canvas.width);
  const spots = spotsOf(scene, res, size.width, size.height).filter((q) => q.w);
  drawLines(context2d(canvas), skeletonIn(scene, res, spots, size.width, size.height), 3);
}
