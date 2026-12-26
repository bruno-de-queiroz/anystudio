import { listModels } from '../api';
import type { Draw, Drawn } from '../lib/prompts';
import type { ModelInfo } from '../lib/prompts/picture';
import { asPhotographed, atHome, plateKey, type Resources } from '../lib/stage';
import { formatSize, sizeAt } from '../model';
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

async function placePicture(ctx: StageContext, frame: number, seen: Room): Promise<string> {
  let p = ctx.project();
  const f = stageFrame(p, frame)!;
  const scene = sceneOfFrame(p, frame, srcIn(ctx.api, ctx.id));
  await ctx.resources.ready(scene);
  const picture = scene.place && ctx.resources.picture(scene.place.url);
  if (!f.cam || !picture || (atHome(scene, picture) && asPhotographed(scene.place!))) return seen.i;
  const room = (await frameRoom(ctx, frame)) ?? seen;
  p = ctx.project();
  const key = plateKey({ id: room.i, pano: room.pano, sharp: room.sharp, props: placeRoom(p, stageResolved(p, frame), f.stage?.n)?.props }, f.cam, String((p.film as { format?: string }).format));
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
      const { frame, knobs, read } = wanted;
      const ctx = film.work && { ...at, jobs: film.work.jobs, film: film.work.film };
      if (ctx) {
        await arrangeFrame(ctx, frame);
        for (const r of stageResolved(project(), frame)) await measureBody(ctx, r).catch(() => {}); // without one, a plain figure stands in
        ctx.film.result((p) => settle(p, frame));
      }
      const p = project();
      const room = placeRoom(p, stageResolved(p, frame), stageFrame(p, frame)?.stage?.n);
      let place = '';
      let scene: Drawn['scene'];
      if (room) {
        if (!read) {
          if (!ctx) throw new Error('This frame cannot be painted from here.');
          place = await placePicture(ctx, frame, room);
        }
        const [width, height] = sizeAt(formatSize((p.film as { format?: string }).format), knobs.mp);
        scene = await factsOf(sceneOfFrame(p, frame, srcIn(api, at.id)), at.resources, width, height, place);
      }
      return {
        scene,
        models: await known(),
        project: project(),
        fill: (request) => filler.fill(at, frame, request, async () => place),
      };
    }
    const { shot, fill } = createAssetShot({ ...at, jobs: film.work?.jobs }, filler, wanted);
    return { models: await known(), shot, fill };
  };

}
