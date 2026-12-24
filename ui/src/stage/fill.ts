/*
 * Gives a picture request its pictures: every '@...' name of it is drawn from the stage, uploaded and replaced
 * by the file, under the names the old app used. Each one is drawn once until something it shows changes.
 */
import {
  drawRoom, hash, nodePictures, onePicture, studioPose,
  type Blocked, type NodePictures, type StageScene, type TurnMode,
} from '../lib/stage';
import { Cache } from '../lib/stage/cache';
import { context2d, newCanvas } from '../lib/stage/canvas';
import { resolve, type Id, type Project } from '../model';
import { png, srcIn, type StageContext } from './context';
import { sceneOfFrame, stageFrame, stageResolved, wallsOf, START_CAMERA } from './scene';

/** The parts of a picture request that can name pictures which are drawn first. */
export interface Drawn {
  images?: (string | { grid: string[] })[];
  place?: string;
  poses?: string | object[];
  spots?: string;
  width: number;
  height: number;
}

export type FillContext = Pick<StageContext, 'id' | 'project' | 'api' | 'resources'>;

/** The tiles of a picture, shuffled: a model takes the colours from it and cannot copy the place. */
function paintSamples(picture: HTMLImageElement): HTMLCanvasElement {
  const n = 6;
  const tile = 160;
  const out = newCanvas(n * tile, n * tile);
  const g = context2d(out);
  const order = [...Array(n * n).keys()];
  let r = 3;
  for (let k = order.length - 1; k > 0; k--) {
    r = (r * 48271) % 2147483647;
    const j = r % (k + 1);
    [order[k], order[j]] = [order[j]!, order[k]!];
  }
  const w = picture.naturalWidth / n;
  const h = picture.naturalHeight / n;
  order.forEach((from, k) =>
    g.drawImage(picture, (from % n) * w, Math.floor(from / n) * h, w, h, (k % n) * tile, Math.floor(k / n) * tile, tile, tile),
  );
  return out;
}

async function load(url: string): Promise<HTMLImageElement> {
  const picture = new Image();
  picture.src = url;
  await picture.decode();
  return picture;
}

export function createFiller() {
  const uploads = new Cache<Promise<string>>(64);
  const drawings = new Cache<Promise<NodePictures>>(4);

  /* a failed try is not kept */
  function once<T>(box: Cache<Promise<T>>, key: string, make: () => Promise<T>): Promise<T> {
    const known = box.get(key);
    if (known) return known;
    const made = box.set(key, make());
    made.catch(() => void (box.get(key) === made && box.delete(key)));
    return made;
  }

  const send = (ctx: FillContext, name: string, canvas: () => HTMLCanvasElement | Promise<HTMLCanvasElement>) =>
    once(uploads, `${ctx.id} ${name}`, async () => ctx.api.upload(ctx.id, 'camera', await png(await canvas()), name, true));
  /* named by what is in it */
  const sendDrawn = (ctx: FillContext, kind: string, canvas: HTMLCanvasElement) =>
    send(ctx, `${kind}-${hash(canvas.toDataURL())}.png`, () => canvas);

  const origin = (p: Project, file: string) => (p.film as { moved?: Record<string, string> }).moved?.[file] || file;

  /** One person, seen once: cut from the sheet for the side the camera sees. */
  async function one(ctx: FillContext, frame: number | undefined, asset: Id, side: number, left: boolean): Promise<string> {
    const p = ctx.project();
    const here = frame === undefined ? [] : stageResolved(p, frame);
    const r = here.find((x) => x.asset.id === asset) ?? resolve(p, { level: 'film' }).find((x) => x.asset.id === asset);
    const view = r?.views[0] ?? p.assets.find((a) => a.id === asset)?.states[0]?.views[0];
    if (!view?.i) throw new Error('A person of this frame has no picture yet.');
    if (p.assets.find((a) => a.id === asset)?.t !== 'Character' || view.multi === '') return view.i;
    const cuts = await ctx.resources.cutOutsLoaded(ctx.api.fileSrc(ctx.id, view.i));
    if (!cuts.length) return view.i;
    const k = cuts.length < 3 ? 0 : side;
    const flip = k === 1 && left;
    const name = `one-${hash(origin(p, view.i))}${k ? `-${k}${flip ? 'l' : ''}` : ''}.png`;
    return send(ctx, name, () => onePicture(cuts[k]!, flip));
  }

  /** A plain room with its blocked figures, for the frames whose camera has no real place. */
  function blocks(ctx: FillContext, frame: number): Promise<string> {
    const p = ctx.project();
    const f = stageFrame(p, frame)!;
    const film = p.film as { format?: string };
    const cam = f.cam ?? START_CAMERA;
    const figures: Blocked[] = f.figs ?? [];
    const walls = wallsOf(f, stageResolved(p, frame));
    const name = `blocks-${hash(JSON.stringify([2, cam, film.format, f.geo || walls, figures]))}.png`;
    return send(ctx, name, () => {
      const { format } = sceneOfFrame(p, frame, srcIn(ctx.api, ctx.id));
      const out = newCanvas(format.width, format.height);
      drawRoom(out, cam, walls, f.geo ?? null, figures);
      return out;
    });
  }

  function pictures(ctx: FillContext, scene: StageScene, width: number, height: number) {
    const key = JSON.stringify([ctx.id, width, height, scene]);
    return once(drawings, key, () => nodePictures(scene, ctx.resources, { width, height }));
  }

  /** `place`: the file of the place from the frame's camera, asked for only when the request names it. */
  async function fill<T extends Drawn>(
    ctx: FillContext,
    frame: number | undefined,
    body: T,
    place: () => Promise<string>,
    extra: Record<string, () => Promise<string>> = {},
  ): Promise<T> {
    const at = () => {
      if (frame === undefined) throw new Error('This picture can only be drawn for a frame.');
      return frame;
    };
    const drawn = () => pictures(ctx, sceneOfFrame(ctx.project(), at(), srcIn(ctx.api, ctx.id)), body.width, body.height);
    const file = async (name: string): Promise<string> => {
      if (extra[name]) return extra[name]();
      if (name === '@plan') throw new Error('A floor plan cannot be drawn yet.');
      if (name === '@stage' || name === '@plate') return place();
      if (name === '@view') return blocks(ctx, at());
      if (name === '@poses' || name === '@map' || name === '@spots') {
        const kind = name.slice(1) as 'poses' | 'map' | 'spots';
        return sendDrawn(ctx, kind, (await drawn())[kind]);
      }
      const person = /^@one([012])?([lr])?:(.+)$/.exec(name);
      if (person) return one(ctx, frame, person[3]!, Number(person[1] ?? 0), person[2] === 'l');
      if (name.startsWith('@paint:')) {
        const from = name.slice(7);
        const paint = `paint-${hash(origin(ctx.project(), from))}.png`;
        return send(ctx, paint, async () => paintSamples(await load(ctx.api.fileSrc(ctx.id, from))));
      }
      return name;
    };
    const out: T = { ...body };
    // one after the other, so that the place is painted only once
    if (body.images) {
      const images: (string | { grid: string[] })[] = [];
      for (const image of body.images) images.push(typeof image === 'string' ? await file(image) : image);
      out.images = images;
    }
    if (body.place) out.place = await file(body.place);
    if (typeof body.poses === 'string') out.poses = await file(body.poses);
    if (body.spots) out.spots = await file(body.spots);
    return out;
  }

  /** The pose of a studio camera as the picture node gets it, and in how many rows. */
  async function studio(ctx: FillContext, scene: StageScene, mode: TurnMode, width: number, height: number) {
    await ctx.resources.ready(scene);
    const { canvas, rows } = studioPose(scene, mode, ctx.resources, width, height);
    return { rows, file: await sendDrawn(ctx, 'pose', canvas) };
  }

  return { fill, studio };
}
