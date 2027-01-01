import { listModels } from '../api';
import type { Draw, Drawn } from '../lib/prompts';
import { frameModel, type Model, type ModelInfo } from '../lib/prompts/picture';
import { asPhotographed, atHome, plateKey, type Resources } from '../lib/stage';
import { FRAMES_ONLY, formatSize, sizeAt } from '../model';
import { arrangeFrame } from './arrange';
import { createAssetShot } from './asset-shot';
import { serverApi, srcIn, stageResources, type StageApi, type StageContext } from './context';
import { measureBody } from './bodies';
import { createFiller, type FillContext } from './fill';
import { settle } from './edits';
import { frameRoom, paintPlate } from './jobs';
import { factsOf } from './scene-facts';
import { placeRoom, sceneOfFrame, stageFrame, stageResolved, type Room } from './scene';

interface Options {
  api?: StageApi;
  resources?: () => Resources;
  models?: typeof listModels;
}

/** The place from the camera of a frame. It answers as soon as its job is sent, so that the people are drawn while the place is painted.
    seed: for a frame that is only its place, so that another number paints another one. */
async function placePicture(ctx: StageContext, frame: number, seen: Room, seed?: number): Promise<() => Promise<string>> {
  let p = ctx.project();
  const f = stageFrame(p, frame)!;
  const scene = sceneOfFrame(p, frame, srcIn(ctx.api, ctx.id));
  await ctx.resources.ready(scene);
  const picture = scene.place && ctx.resources.picture(scene.place.url);
  if (!f.cam || !picture || (atHome(scene, picture) && asPhotographed(scene.place!))) return async () => seen.i;
  const room = (await frameRoom(ctx, frame)) ?? seen;
  p = ctx.project();
  const key = plateKey({ id: room.i, pano: room.pano, sharp: room.sharp, props: placeRoom(p, stageResolved(p, frame), f.stage)?.props }, f.cam, String((p.film as { format?: string }).format));
  const plate = f.stage?.plate;
  const other = seed !== undefined && !!f.img && (f.seeds as Record<string, number> | undefined)?.[f.img as string] !== seed;
  if (plate?.k === key && !other) return async () => plate.i;
  let sent!: () => void;
  const started = new Promise<void>((r) => (sent = r));
  const painted = paintPlate(ctx, frame, () => '', sent, seed).then((file) => {
    if (!file) throw new Error('The place was not painted.');
    return file;
  });
  painted.catch(() => {}); // whoever waits for the picture hears it
  await Promise.race([started, painted]);
  return () => painted;
}

export function createDraw({ api = serverApi, resources = stageResources, models = listModels }: Options = {}): Draw {
  const filler = createFiller();
  const known = async (): Promise<ModelInfo[]> => (await models().catch(() => [])) as ModelInfo[];

  return async (film, wanted): Promise<Drawn> => {
    const project = film.work?.project ?? (() => film.project);
    const at: FillContext = { id: film.id, project, api, resources: resources() };
    if ('frame' in wanted) {
      const { frame, knobs, read } = wanted;
      const have = await known();
      const usual = () => frameModel(project(), frame, have);
      const before = usual();
      const ctx = film.work && { ...at, jobs: film.work.jobs, film: film.work.film };
      if (ctx) {
        await arrangeFrame(ctx, frame);
        for (const r of stageResolved(project(), frame)) await measureBody(ctx, r).catch(() => {}); // without one, a plain figure stands in
        ctx.film.result((p) => settle(p, frame));
      }
      const model = knobs.model === before ? usual() : (knobs.model as Model); // its place may just have got its panorama
      const p = project();
      const room = placeRoom(p, stageResolved(p, frame), stageFrame(p, frame)?.stage);
      let place = async () => '';
      let scene: Drawn['scene'];
      if (room) {
        const [width, height] = sizeAt(formatSize((p.film as { format?: string }).format), knobs.mp);
        scene = await factsOf(sceneOfFrame(p, frame, srcIn(api, at.id)), at.resources, width, height, read ? '' : '@stage');
        if (!read) {
          if (!ctx) throw new Error('This frame cannot be painted from here.');
          if (model === FRAMES_ONLY && scene.around) place = async () => ((await frameRoom(ctx, frame)) ?? room).i;
          else place = await placePicture(ctx, frame, room, scene.people.length || scene.things.length ? undefined : knobs.seed);
        }
      }
      return {
        scene,
        model,
        models: have,
        project: project(),
        fill: (request) => filler.fill(at, frame, request, place),
      };
    }
    const { shot, fill } = createAssetShot({ ...at, jobs: film.work?.jobs }, filler, wanted);
    return { models: await known(), shot, fill };
  };

}
