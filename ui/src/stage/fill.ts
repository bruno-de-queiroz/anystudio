import {
  castPicture, drawRoom, hash, laidOut, onePicture, personCut, posePicture, propsPage, propsSeen, studioPose, wholeView,
  type Blocked, type CastPicture, type PosePicture, type StageScene, type TurnMode,
} from '../lib/stage';
import { Cache } from '../lib/stage/cache';
import { context2d, newCanvas } from '../lib/stage/canvas';
import type { PersonRequest } from '../lib/prompts/picture';
import { type Id, type Project } from '../model';
import { png, srcIn, type StageContext } from './context';
import { sceneOfFrame, stageFrame, stageResolved, wallsOf, START_CAMERA } from './scene';

export interface Drawn {
  images?: (string | { grid: string[] })[];
  place?: string;
  spots?: string;
  poses?: string;
  view?: string;
  people?: PersonRequest[];
  front?: string;
  front_spots?: string;
  surfaces?: string;
  width: number;
  height: number;
}

export type FillContext = Pick<StageContext, 'id' | 'project' | 'api' | 'resources'>;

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

const CAST = { '@cast': 'picture', '@spots': 'spots', '@front': 'front', '@frontSpots': 'frontSpots' } as const;

export function createFiller() {
  const uploads = new Cache<Promise<string>>(64);
  const drawings = new Cache<Promise<CastPicture>>(4);
  const posed = new Cache<Promise<PosePicture>>(8);

  function once<T>(box: Cache<Promise<T>>, key: string, make: () => Promise<T>): Promise<T> {
    const known = box.get(key);
    if (known) return known;
    const made = box.set(key, make());
    made.catch(() => void (box.get(key) === made && box.delete(key)));
    return made;
  }

  const send = (ctx: FillContext, name: string, canvas: () => HTMLCanvasElement | Promise<HTMLCanvasElement>) =>
    once(uploads, `${ctx.id} ${name}`, async () => ctx.api.upload(ctx.id, 'camera', await png(await canvas()), name, true));
  const sendDrawn = (ctx: FillContext, kind: string, canvas: HTMLCanvasElement) =>
    send(ctx, `${kind}-${hash(canvas.toDataURL())}.png`, () => canvas);

  const origin = (p: Project, file: string) => (p.film as { moved?: Record<string, string> }).moved?.[file] || file;

  async function one(ctx: FillContext, frame: number | undefined, asset: Id, side: number, left: boolean): Promise<string> {
    const p = ctx.project();
    const here = frame === undefined ? [] : stageResolved(p, frame);
    const r = here.find((x) => x.asset.id === asset);
    const view = r?.views[0] ?? p.assets.find((a) => a.id === asset)?.states[0]?.views[0];
    if (!view?.i) throw new Error('A person of this frame has no picture yet.');
    if (p.assets.find((a) => a.id === asset)?.t !== 'Character' || view.multi === '') return view.i;
    const cuts = await ctx.resources.cutOutsLoaded(ctx.api.fileSrc(ctx.id, view.i));
    const cut = personCut(cuts, (['front', 'side', 'back'] as const)[side]!, left);
    if (!cut) return view.i;
    const name = `one-${hash(origin(p, view.i))}-${cuts.indexOf(cut.picture)}${cut.flip ? 'r' : ''}.png`;
    return send(ctx, name, () => onePicture(cut.picture, cut.flip));
  }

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

  function withCast(ctx: FillContext, scene: StageScene, place: string, width: number, height: number) {
    const key = JSON.stringify([ctx.id, width, height, place, scene]);
    return once(drawings, key, async () => castPicture(scene, ctx.resources, { width, height }, await load(ctx.api.fileSrc(ctx.id, place))));
  }

  function withPose(ctx: FillContext, scene: StageScene, person: PersonRequest, width: number, height: number) {
    const name = person.lines.replace('@lines:', '');
    const key = JSON.stringify([ctx.id, width, height, name, !person.body, scene]);
    return once(posed, key, () => posePicture(scene, ctx.resources, name, { width, height }, !person.body));
  }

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
    const file = async (name: string): Promise<string> => {
      if (extra[name]) return extra[name]();
      if (name === '@stage' || name === '@plate') return place();
      if (name === '@whole' || name === '@sharp') {
        await place(); // its panorama
        const scene = sceneOfFrame(ctx.project(), at(), srcIn(ctx.api, ctx.id));
        return sendDrawn(ctx, name.slice(1), await wholeView(scene, ctx.resources, body.width, body.height, name === '@sharp'));
      }
      if (name === '@plan') {
        await place();
        const scene = sceneOfFrame(ctx.project(), at(), srcIn(ctx.api, ctx.id));
        const plan = await ctx.api.planOf(ctx.id, { panorama: scene.place!.pano!, sides: laidOut(scene.place!.geo.box!) });
        return sendDrawn(ctx, 'plan', await wholeView({ ...scene, place: { ...scene.place!, panoUrl: ctx.api.fileSrc(ctx.id, plan) } }, ctx.resources, body.width, body.height, true));
      }
      if (name === '@panorama') {
        await place();
        return sceneOfFrame(ctx.project(), at(), srcIn(ctx.api, ctx.id)).place!.pano!;
      }
      if (name === '@things') {
        const scene = sceneOfFrame(ctx.project(), at(), srcIn(ctx.api, ctx.id));
        await ctx.resources.ready(scene);
        return sendDrawn(ctx, 'things', propsPage(propsSeen(scene, ctx.resources, body.width, body.height), ctx.resources));
      }
      if (name === '@view') return blocks(ctx, at());
      if (name in CAST) {
        const scene = sceneOfFrame(ctx.project(), at(), srcIn(ctx.api, ctx.id));
        const drawn = await withCast(ctx, scene, await place(), body.width, body.height);
        return sendDrawn(ctx, name.slice(1), drawn[CAST[name as keyof typeof CAST]]);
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
    if (body.people) { // first: the place may still be painted
      const scene = sceneOfFrame(ctx.project(), at(), srcIn(ctx.api, ctx.id));
      out.people = await Promise.all(body.people.map(async (person) => {
        const drawn = await withPose(ctx, scene, person, body.width, body.height);
        const [look, lines, mannequin] = await Promise.all([file(person.look), sendDrawn(ctx, 'lines', drawn.lines), person.body && sendDrawn(ctx, 'mannequin', drawn.body)]);
        return { ...person, look, lines, ...(mannequin && { body: mannequin }) };
      }));
    }
    if (body.images) {
      const images: (string | { grid: string[] })[] = [];
      for (const image of body.images) images.push(typeof image === 'string' ? await file(image) : image);
      out.images = images;
    }
    if (body.place) out.place = await file(body.place);
    if (body.spots) out.spots = await file(body.spots);
    if (body.front) out.front = await file(body.front);
    if (body.front_spots) out.front_spots = await file(body.front_spots);
    if (body.surfaces) out.surfaces = await file(body.surfaces);
    if (body.poses) out.poses = await file(body.poses);
    if (body.view) out.view = await file(body.view);
    return out;
  }

  async function studio(ctx: FillContext, scene: StageScene, mode: TurnMode, width: number, height: number) {
    await ctx.resources.ready(scene);
    const { canvas, rows } = studioPose(scene, mode, ctx.resources, width, height);
    return { rows, file: await sendDrawn(ctx, 'pose', canvas) };
  }

  return { fill, studio };
}
