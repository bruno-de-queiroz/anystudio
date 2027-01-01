import { drawSkeleton, lensOf, skeletonOf, type SkeletonCanvas, type SkeletonFigure } from '../poses';
import type { Size } from '../shared';
import { atHome } from './camera';
import { context2d, layer, newCanvas } from './canvas';
import { drawBody } from './figures';
import { faceLeft, sheetCut, trimEdge, type Pixels } from './sheet';
import { cover, drawStage } from './draw';
import { castOf, hiddenBy } from './facts';
import { isHole } from './panorama';
import type { Resources } from './resources';
import { inPanorama, nearestProp, propCards, shownOf } from './roomProps';
import type { Seen } from './seen';
import { lensAt, sidesTo } from './solid';
import { drawOne, type Spot } from './spots';
import type { Camera, RoomProp, StageScene } from './types';
import { reachOf, sharedPart, touched } from './walls';

const HORIZON = 20000; // cm: the ground of an open place goes on, or the edge of its half ball becomes the horizon
const BESIDE = 1; // m: so close to the camera the surface of a photo that was taken elsewhere is torn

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

export const personCut = (cuts: HTMLCanvasElement[], view: Seen['view'], left: boolean) =>
  sheetCut(cuts, view, left, (front, side) => faceLeft(pixelsOf(front), pixelsOf(side)));

function forMap(picture: HTMLCanvasElement): HTMLCanvasElement {
  const { width, height } = picture;
  const [v, g] = layer(width, height);
  g.drawImage(picture, 0, 0);
  const all = g.getImageData(0, 0, width, height);
  trimEdge(all);
  g.putImageData(all, 0, 0);
  return v;
}

export interface CastPicture {
  picture: HTMLCanvasElement;
  spots: HTMLCanvasElement; // white where a thing is
  front: HTMLCanvasElement; // the things in front of a person, on black
  frontSpots: HTMLCanvasElement;
}

/* white where the picture has something, on black */
function whereIn(picture: HTMLCanvasElement): HTMLCanvasElement {
  const { width, height } = picture;
  const [spots, s] = layer(width, height);
  s.drawImage(picture, 0, 0);
  s.globalCompositeOperation = 'source-in';
  s.fillStyle = '#fff';
  s.fillRect(0, 0, width, height);
  s.globalCompositeOperation = 'destination-over';
  s.fillStyle = '#000';
  s.fillRect(0, 0, width, height);
  return spots;
}

/* the place with the things of the view in the look of their own pictures. People are painted later, over it, and the things in front of them last */
export async function castPicture(scene: StageScene, res: Resources, { width: W, height: H }: Size, place: HTMLImageElement): Promise<CastPicture> {
  await res.ready(scene);
  const [[picture, g], [front, f]] = [layer(W, H), layer(W, H)];
  const cast = castOf(scene, res, W, H);
  for (const q of cast.S)
    if (!q.body) (cast.front.includes(q) ? f : g).drawImage(drawOne({ ...q, cut: q.cut && { ...q.cut, c: forMap(q.cut.c) } }, scene, res, W, H), 0, 0);
  const [spots, frontSpots] = [whereIn(picture), whereIn(front)];
  g.globalCompositeOperation = 'destination-over';
  cover(g, place, W, H);
  return { picture, spots, front, frontSpots };
}

export interface PosePicture {
  lines: HTMLCanvasElement;
  body: HTMLCanvasElement;
}

/* one person of the view alone, as lines and as a mannequin */
export async function posePicture(scene: StageScene, res: Resources, name: string, { width: W, height: H }: Size, near: boolean): Promise<PosePicture> {
  await res.ready(scene);
  const q = castOf(scene, res, W, H).P.find((x) => x.a.name === name);
  if (!q) throw new Error('A person of this frame is not in the picture.');
  const [[lines, g], [body, b]] = [layer(W, H), layer(W, H)];
  g.fillStyle = '#000';
  g.fillRect(0, 0, W, H);
  drawLines(g, skeletonIn(scene, res, [q], W, H), Math.max(2, W / (near ? 274 : 480)));
  b.fillStyle = '#e8e4dc';
  b.fillRect(0, 0, W, H);
  if (!res.drawPerson(b, q.a.body, q.p, 0, scene.camera, W, H)) drawBody(b, lensOf(scene.camera, W, H), q.body!, W, H);
  return { lines, body };
}

const SHARPER = [[5, 2.2], [2, 1.2]] as const; // how far around a pixel, in a picture that is 1856 wide, and how much
const SMOOTH = 0.07; // for each mm of the lens
const NOISE = 2; // of 255
const BESIDE_IT = 4; // pixels. What gets darker or brighter than all that is so near is a second line beside an edge, and would be painted too
const BEYOND = 0.3; // as much of it is left, or boards look flat

/* lens: what a longer one enlarges is smoothed first, or the edges of its pixels become a grid of crosses */
function sharpen(picture: HTMLCanvasElement, lens: number): ImageData {
  const { width, height } = picture;
  const [v, g] = layer(width, height);
  g.filter = `blur(${(SMOOTH * lens * width) / 1856}px)`;
  g.drawImage(picture, 0, 0);
  g.filter = 'none';
  const was = g.getImageData(0, 0, width, height);
  let sharp!: ImageData;
  for (const [far, much] of SHARPER) {
    const [, b] = layer(width, height);
    b.filter = `blur(${(far * width) / 1856}px)`;
    b.drawImage(v, 0, 0);
    const soft = b.getImageData(0, 0, width, height).data;
    sharp = g.getImageData(0, 0, width, height);
    const { data } = sharp;
    for (let i = 0; i < data.length; i++) {
      const more = data[i]! - soft[i]!;
      if (i % 4 < 3 && Math.abs(more) > NOISE) data[i]! += more * much;
    }
    g.putImageData(sharp, 0, 0);
  }
  const [low, high] = [Math.min, Math.max].map((pick) => around(was, Math.round((BESIDE_IT * width) / 1856), pick)) as [Uint8ClampedArray, Uint8ClampedArray];
  sharp.data.forEach((value, i) => {
    const within = Math.min(high[i]!, Math.max(low[i]!, value));
    sharp.data[i] = within + (value - within) * BEYOND;
  });
  return sharp;
}

/* the darkest or brightest value near every pixel */
function around({ data, width, height }: Pixels, far: number, pick: (a: number, b: number) => number): Uint8ClampedArray {
  let from: Uint8ClampedArray = new Uint8ClampedArray(data);
  for (const step of [4, 4 * width]) {
    const out = from.slice();
    for (let k = 1; k <= far; k++)
      for (let i = 0; i < width * height * 4; i++) out[i] = pick(out[i]!, pick(from[i - k * step] ?? out[i]!, from[i + k * step] ?? out[i]!));
    from = out;
  }
  return from;
}

/** A closed room with everything in it, for the model that paints it. Its edges are sharper than in the panorama, or the model takes the camera of a sharper picture. The people stay as they are, or they get an arm too many, and so do the props, which are not soft. */
export async function wholeView(scene: StageScene, res: Resources, W: number, H: number): Promise<HTMLCanvasElement> {
  await res.ready(scene);
  const [all, empty] = [newCanvas(W, H), newCanvas(W, H)];
  if (!drawStage(all, scene, res)) throw new Error('The place could not be drawn from this camera.');
  drawStage(empty, { ...scene, who: {}, place: { ...scene.place!, props: [] } }, res);
  const [now, was] = [pixelsOf(all).data, pixelsOf(empty).data];
  const out = sharpen(empty, scene.camera.lens);
  for (let i = 0; i < now.length; i += 4) if ([0, 1, 2].some((c) => Math.abs(now[i + c]! - was[i + c]!) > NOISE)) out.data.set([now[i]!, now[i + 1]!, now[i + 2]!], i);
  context2d(all).putImageData(out, 0, 0);
  return all;
}

const PAGE = { width: 1536, height: 1024 };
const ON_PAGE = 6;
const ENOUGH = 0.003; // of the picture
const WINDOWS = 90; // pixels high
const LARGE = 0.06; // of the picture: it is shown from the front too
const GAP = 16;
const ROUND = 1.5; // pixels of a sheet

/** The props of a place that this camera sees, those first that fill most of the picture. row: the view of their sheet that is nearest to what it sees. */
export function propsSeen({ place, camera }: Pick<StageScene, 'place' | 'camera'>, res: Resources, W: number, H: number): { prop: RoomProp; shown: number; row: number; mirrored?: boolean }[] {
  if (!place) return [];
  const { cards } = propCards(place, res, camera, Math.round(W / 4), Math.round(H / 4));
  const shown = cards.length ? shownOf(cards) : [];
  const lens = lensOf(camera, W, H);
  return cards
    .map(({ prop, foot }, i) => ({ prop, shown: shown[i]!, ...sidesTo(prop.solid!.sides, lensAt(lens, foot, prop.t, prop.h, prop.solid!.by).eye)[0]! }))
    .filter((q) => q.shown > ENOUGH)
    .sort((a, b) => b.shown - a.shown)
    .slice(0, ON_PAGE);
}

/** These props up close, as their sheets show them: the view of a place has only the shape of their edges, and little of what they are made of. */
export function propsPage(props: ReturnType<typeof propsSeen>, res: Resources): HTMLCanvasElement {
  const { width, height } = PAGE;
  const cuts = props.flatMap(({ prop, shown, row, mirrored }) => {
    const { look, sides } = prop.solid!;
    const front = sides.find((s) => s.straight && s.eye[2] > 0.5);
    const first = { look, sides, row, mirrored };
    return shown > LARGE && front && front.row !== row ? [first, { ...first, row: front.row, mirrored: false }] : [first];
  }).map(({ look, sides, row, mirrored }) => {
    const picture = res.picture(look)!;
    const size = picture.naturalHeight / (Math.max(...sides.map((s) => s.row)) + 1);
    const [cut, c] = layer(picture.naturalWidth, Math.round(size));
    c.drawImage(picture, 0, -row * size);
    return { cut, mirrored, ...boxOf(pixelsOf(cut)) };
  });
  const [page, g] = layer(width, height);
  g.fillStyle = '#e5e5e5';
  g.fillRect(0, 0, width, height);
  const { rows } = [1, 2, 3].map((n) => inRows(cuts, n)).sort((a, b) => b.filled - a.filled)[0]!;
  rows.forEach((row, k) => {
    const high = row.high - GAP;
    let x = (width - row.wide) / 2;
    for (const { cut, mirrored, ...box } of row.cuts) {
      const scale = high / box.h;
      const wide = box.w * scale;
      g.save();
      g.translate(x + (GAP + wide) / 2, ((k + 0.5) * height) / rows.length);
      if (mirrored) g.scale(-1, 1);
      g.drawImage(smooth(cut, scale), box.x * scale, box.y * scale, wide, high, -wide / 2, -high / 2, wide, high);
      g.restore();
      x += wide + GAP;
    }
  });
  return page;
}

/* so many rows, each as high as it can be */
function inRows<T extends { w: number; h: number }>(cuts: T[], n: number) {
  const across = Math.ceil(cuts.length / n);
  const rows = Array.from({ length: Math.ceil(cuts.length / across) }, (_, k) => cuts.slice(k * across, (k + 1) * across)).map((row) => {
    const shape = row.reduce((sum, { w, h }) => sum + w / h, 0);
    const high = Math.min(PAGE.height / Math.ceil(cuts.length / across), (PAGE.width - GAP * row.length) / shape + GAP);
    return { cuts: row, high, wide: (high - GAP) * shape + GAP * row.length };
  });
  return { rows, filled: rows.reduce((sum, { high, wide }) => sum + high * wide, 0) };
}

/* larger, with a clean outline: it was cut out pixel by pixel */
function smooth(cut: HTMLCanvasElement, scale: number): HTMLCanvasElement {
  const [w, h] = [cut.width, cut.height].map((v) => Math.round(v * scale)) as [number, number];
  const [[soft, s], [large, g]] = [layer(w, h), layer(w, h)];
  s.filter = `blur(${ROUND * scale}px)`;
  s.drawImage(cut, 0, 0, w, h);
  const mask = s.getImageData(0, 0, w, h);
  for (let i = 3; i < mask.data.length; i += 4) mask.data[i] = (mask.data[i]! - 128) * 6 + 128;
  s.putImageData(mask, 0, 0);
  g.imageSmoothingQuality = 'high';
  for (const [x, y] of [[-1, 0], [1, 0], [0, -1], [0, 1], [0, 0]] as const) g.drawImage(cut, x * ROUND * scale, y * ROUND * scale, w, h);
  g.globalCompositeOperation = 'destination-in';
  g.drawImage(soft, 0, 0);
  return large;
}

function boxOf({ data, width, height }: Pixels) {
  let [x, y, right, end] = [width, height, 0, 0];
  for (let i = 0; i < width * height; i++) {
    if (data[i * 4 + 3]! < 128) continue;
    const [a, b] = [i % width, Math.floor(i / width)];
    [x, y, right, end] = [Math.min(x, a), Math.min(y, b), Math.max(right, a + 1), Math.max(end, b + 1)];
  }
  return { x, y, w: right - x, h: end - y };
}

export function emptyView(scene: StageScene, res: Resources, W: number, H: number): HTMLCanvasElement {
  const v = newCanvas(W, H);
  if (!drawStage(v, scene, res, { empty: true })) throw new Error('The place could not be drawn from this camera.');
  return v;
}

/** What the panorama of a place has before a camera, only for the model that reads it: painted from it, it would stay as it is. */
export function aroundView({ place, camera }: StageScene, res: Resources, W: number, H: number): HTMLCanvasElement {
  const [out, g] = layer(W, H);
  res.drawWalls(g, place!, camera, W, H);
  return out;
}

/** The windows of a closed room in black, and nothing else. */
export function windowsView({ place, camera }: Pick<StageScene, 'place' | 'camera'>, res: Resources, W: number, H: number): HTMLCanvasElement {
  const [out, g] = layer(W, H);
  res.drawWindows(g, place!, camera, W, H);
  return out;
}

/** If a camera sees a window of a room, and not only a sliver of it. */
export function seesWindow(scene: Pick<StageScene, 'place' | 'camera'>, res: Resources, aspect: number): boolean {
  const { data } = pixelsOf(windowsView(scene, res, Math.round(WINDOWS * aspect), WINDOWS));
  return data.filter((v, i) => i % 4 === 3 && v > 127).length > (data.length / 4) * ENOUGH;
}

/** Where the horizon is in the picture of a camera, 0 on top to 1 */
export function horizonAt(camera: Camera, aspect: number): number {
  const { eye, forward, toScreen } = lensOf(camera, aspect, 1);
  return toScreen([eye[0] + forward[0], eye[1], eye[2] + forward[2]])[1];
}

/** How far everything in a closed room is from the camera, near is white. */
export function depthView({ place, camera }: StageScene, res: Resources, W: number, H: number): HTMLCanvasElement {
  const [out, g] = layer(W, H);
  const box = place!.geo.box!;
  const [near, far] = reachOf(box, camera, W / H);
  const depth: [number, number] = [Math.min(near, nearestProp(place!, res, camera, W / H)), box.ball ? 0 : far]; // all white, two near things are one
  const { cards, gone } = propCards(place!, res, camera, W, H, depth);
  g.fillStyle = '#000';
  g.fillRect(0, 0, W, H);
  res.drawWalls(g, box.ball ? { ...place!, geo: { ...place!.geo, box: { ...box, ball: { ...box.ball, r: HORIZON } } } } : place!, camera, W, H, { depth });
  const photo = res.picture(place!.url)!;
  const beside = inPanorama(place!, res) ? BESIDE : undefined;
  const seen = (free: boolean) => {
    g.globalCompositeOperation = 'lighten'; // the nearest is seen
    res.drawMesh(g, place!, camera, W, H, { over: true, clean: photo.naturalWidth / photo.naturalHeight, depth, near: beside, gone, free });
    for (const view of place!.views ?? []) res.drawView(g, place!, view, camera, W, H, { depth, near: beside, free });
  };
  seen(false);
  g.globalCompositeOperation = 'source-over';
  g.drawImage(windowsView({ place, camera }, res, W, H), 0, 0); // also where another view has a plain wall
  seen(true);
  for (const { picture } of cards) g.drawImage(picture, 0, 0);
  return out;
}

/** The good pictures of a room that show what a camera sees of it, in the light of its panorama. The photo of another side is not among them: it would be painted again as it is, and so would a window beside what the camera sees. */
export function roomPictures({ place, camera }: StageScene, res: Resources, aspect: number): HTMLCanvasElement[] {
  const { geo, cam, views = [] } = place!;
  return touched(geo.box!, cam, views, camera, aspect).map((view) => {
    const picture = view ? res.viewPhoto(place!, view)! : (res.photo(place!) as HTMLCanvasElement);
    const [from, to] = sharedPart(geo.box!, cam, view, camera, aspect).map((part) => Math.round(part * picture.width)) as [number, number];
    const [part, g] = layer(to - from, picture.height);
    g.drawImage(picture, -from, 0);
    return part;
  });
}

const AROUND_IT = 0.18; // of its own size: what stands on a thing, its legs and its shadow
const LEAST = 0.025; // of the picture

/** A picture, and white where it shows the things in these boxes, 0..1, with some room around each. */
export function spotsOver(picture: HTMLImageElement, boxes: number[][], W: number, H: number): [HTMLCanvasElement, HTMLCanvasElement] {
  const [[full, f], [v, g]] = [layer(W, H), layer(W, H)];
  f.imageSmoothingQuality = 'high';
  f.drawImage(picture, 0, 0, W, H);
  g.fillStyle = '#000';
  g.fillRect(0, 0, W, H);
  g.fillStyle = '#fff';
  for (const [x, y, w, h] of boxes as [number, number, number, number][]) {
    const [dx, dy] = [Math.max(LEAST, w * AROUND_IT), Math.max(LEAST, h * AROUND_IT)];
    g.fillRect((x - dx) * W, (y - dy) * H, (w + 2 * dx) * W, (h + 2 * dy) * H);
  }
  return [full, v];
}

const LOOKED_AT = 336; // pixels wide
const EDGE = 24;
const LEFT = 0.45; // of the edges in its box. What is behind a thing keeps some

/* how much of the edges in each box stayed */
function edgesIn(before: HTMLImageElement, after: HTMLImageElement, boxes: number[][]): number[] {
  const [W, H] = [LOOKED_AT, Math.round((LOOKED_AT * before.naturalHeight) / before.naturalWidth)];
  const [was, now] = [before, after].map((picture) => {
    const [v, g] = layer(W, H);
    g.imageSmoothingQuality = 'high';
    g.drawImage(picture, 0, 0, W, H);
    const { data } = pixelsOf(v) as ImageData;
    const light = (x: number, y: number) => {
      const i = (y * W + x) * 4;
      return 0.3 * data[i]! + 0.59 * data[i + 1]! + 0.11 * data[i + 2]!;
    };
    return (x: number, y: number) => [light(x + 1, y) - light(x - 1, y), light(x, y + 1) - light(x, y - 1)] as const;
  }) as [(x: number, y: number) => readonly [number, number], (x: number, y: number) => readonly [number, number]];
  return (boxes as [number, number, number, number][]).map(([x, y, w, h]) => {
    let [edges, same] = [0, 0];
    for (let j = Math.max(1, Math.floor(y * H)); j < Math.min(H - 1, (y + h) * H); j++)
      for (let i = Math.max(1, Math.floor(x * W)); i < Math.min(W - 1, (x + w) * W); i++) {
        const [[ax, ay], [bx, by]] = [was(i, j), now(i, j)];
        const strong = Math.hypot(ax, ay);
        if (strong <= EDGE) continue;
        edges++;
        if (Math.hypot(ax - bx, ay - by) < strong / 2) same++;
      }
    return edges && same / edges;
  });
}

/** Which of the things in these boxes, 0..1, a picture still shows after they were taken out of it. */
export const stillThere = (before: HTMLImageElement, after: HTMLImageElement, boxes: number[][]): boolean[] => edgesIn(before, after, boxes).map((same) => same > LEFT);

const CHANGED = 34; // of 255
const GONE = 0.3; // of its outline
const [LITTLE, FEW] = [0.15, 0.2]; // a thing in the dark changes little when it goes, but few of its edges stay

/** The same for things whose outlines are known, also when a thing was painted a little beside its place. labels: a picture with the number of the thing in each of its spots. Undefined for one without an outline. */
export function stillPainted(before: HTMLImageElement, after: HTMLImageElement, labels: HTMLImageElement, numbers: number[], boxes: number[][]): (boolean | undefined)[] {
  const [W, H] = [LOOKED_AT, Math.round((LOOKED_AT * before.naturalHeight) / before.naturalWidth)];
  const [was, now, label] = [before, after, labels].map((picture) => {
    const [v, g] = layer(W, H);
    g.imageSmoothingEnabled = picture !== labels;
    g.imageSmoothingQuality = 'high';
    g.drawImage(picture, 0, 0, W, H);
    return (pixelsOf(v) as ImageData).data;
  }) as [Uint8ClampedArray, Uint8ClampedArray, Uint8ClampedArray];
  const edges = edgesIn(before, after, boxes);
  return numbers.map((n, k) => {
    let [all, changed] = [0, 0];
    for (let i = 0; i < label.length; i += 4) {
      if (label[i] !== n) continue;
      all++;
      if (Math.max(...[i, i + 1, i + 2].map((k) => Math.abs(was[k]! - now[k]!))) > CHANGED) changed++;
    }
    return all ? changed < all * (edges[k]! < FEW ? LITTLE : GONE) : undefined;
  });
}

/* white where a view of the place has a hole */
export function holesOf(view: HTMLCanvasElement): HTMLCanvasElement {
  const [v, g] = layer(view.width, view.height);
  const all = pixelsOf(view) as ImageData;
  const d = all.data;
  for (let i = 0; i < d.length; i += 4) d.fill(isHole(d, i) ? 255 : 0, i, i + 3);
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
