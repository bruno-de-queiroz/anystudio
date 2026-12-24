import { listModels } from '../api';
import type { Draw, Drawn } from '../lib/prompts';
import type { ModelInfo } from '../lib/prompts/picture';
import { atHome, plateKey, type Resources, type StageScene } from '../lib/stage';
import { formatSize, sizeAt } from '../model';
import { placeEverybody } from './arrange';
import { createAssetShot } from './asset-shot';
import { serverApi, srcIn, stageResources, type StageApi, type StageContext } from './context';
import { createFiller, type FillContext } from './fill';
import { nameSpots, paintPlate, spotKey } from './jobs';
import { factsOf } from './scene-facts';
import { placeRoom, sceneOfFrame, stageFrame, stageResolved, type Room } from './scene';

interface Options {
  api?: StageApi;
  resources?: () => Resources;
  models?: typeof listModels;
}

async function placePicture(ctx: StageContext, frame: number, room: Room): Promise<string> {
  const p = ctx.project();
  const f = stageFrame(p, frame)!;
  const scene = sceneOfFrame(p, frame, srcIn(ctx.api, ctx.id));
  await ctx.resources.ready(scene);
  const picture = scene.place && ctx.resources.picture(scene.place.url);
  if (!f.cam || !picture || atHome(scene, picture)) return room.i;
  const key = plateKey({ id: room.i }, f.cam, String((p.film as { format?: string }).format));
  if (f.stage?.plate?.k === key) return f.stage.plate.i;
  const painted = await paintPlate(ctx, frame, () => '');
  if (!painted) throw new Error('The place was not painted.');
  return painted;
}

export function createDraw({ api = serverApi, resources = stageResources, models = listModels }: Options = {}): Draw {
  const filler = createFiller();
  const known = async (): Promise<ModelInfo[]> => (await models().catch(() => [])) as ModelInfo[];

  return async (film, wanted): Promise<Drawn> => {
    const project = film.work?.project ?? (() => film.project);
    const at: FillContext = { id: film.id, project, api, resources: resources() };
    if ('frame' in wanted) {
      const { frame, knobs } = wanted;
      const ctx = film.work && { ...at, jobs: film.work.jobs, film: film.work.film };
      if (ctx) await placeEverybody(ctx, frame);
      const p = project();
      const room = placeRoom(p, stageResolved(p, frame), stageFrame(p, frame)?.stage?.n);
      let place = '';
      let scene: Drawn['scene'];
      if (room) {
        if (!ctx) throw new Error('This frame cannot be painted from here.');
        place = await placePicture(ctx, frame, room);
        const [width, height] = sizeAt(formatSize((p.film as { format?: string }).format), knobs.mp);
        await nameSpots(ctx, frame, place, width, height);
        scene = await measured(at, frame, place, width, height);
      }
      return {
        scene,
        models: await known(),
        project: project(),
        fill: (request) => filler.fill(at, frame, request, async () => place),
      };
    }
    const { shot, fill } = createAssetShot(at, filler, wanted);
    return { models: await known(), shot, fill };
  };

  async function measured(at: FillContext, frame: number, place: string, width: number, height: number) {
    const p = at.project();
    const scene: StageScene = sceneOfFrame(p, frame, srcIn(api, at.id));
    await at.resources.ready(scene);
    const stage = stageFrame(p, frame)?.stage;
    const current = stage?.spots?.k === spotKey(p, scene, at.resources, width, height);
    return factsOf({ scene, res: at.resources, width, height, place, around: current ? stage?.spots?.w : undefined });
  }
}
