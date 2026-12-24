import { listModels } from '../api';
import type { Draw, Drawn } from '../lib/prompts';
import { turnOf, type ModelInfo, type PictureRequest } from '../lib/prompts/picture';
import { atHome, plateKey, studioScene, type Resources, type StageScene } from '../lib/stage';
import { formatSize, sizeAt, type Project } from '../model';
import { serverApi, srcIn, stageResources, type StageApi, type StageContext } from './context';
import { createFiller, type FillContext } from './fill';
import { nameSpots, paintPlate, spotKey } from './jobs';
import { factsOf } from './scene-facts';
import { heightOf, placeRoom, sceneOfFrame, stageFrame, stageResolved, type Room } from './scene';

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
      const p = project();
      const room = placeRoom(p, stageResolved(p, frame), stageFrame(p, frame)?.stage?.n);
      let place = '';
      let scene: Drawn['scene'];
      if (room) {
        if (!film.work) throw new Error('This frame cannot be painted from here.');
        const ctx: StageContext = { ...at, jobs: film.work.jobs, film: film.work.film };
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
    const { asset, state, draft } = wanted;
    return { models: await known(), fill: (request) => filler.fill(at, undefined, request, noPlace, { '@pose': () => posed(at, asset, state, draft, request) }) };
  };

  async function measured(at: FillContext, frame: number, place: string, width: number, height: number) {
    const p = at.project();
    const scene: StageScene = sceneOfFrame(p, frame, srcIn(api, at.id));
    await at.resources.ready(scene);
    const stage = stageFrame(p, frame)?.stage;
    const current = stage?.spots?.k === spotKey(p, scene, at.resources, width, height);
    return factsOf({ scene, res: at.resources, width, height, place, around: current ? stage?.spots?.w : undefined });
  }

  async function posed(at: FillContext, asset: string, state: string, draft: { n: string; multi?: string }, size: PictureRequest): Promise<string> {
    const p: Project = at.project();
    const found = p.assets.find((a) => a.id === asset)!;
    const inState = found.states.find((s) => s.id === state)!;
    const height = heightOf({ asset: found, tall: inState.tall ?? found.tall, look: inState.look || found.look, wear: inState.wear } as Parameters<typeof heightOf>[0]);
    const mode = turnOf({ multi: draft.multi ?? '' } as Parameters<typeof turnOf>[0]);
    const scene = studioScene({ height, view: draft.n, faces: mode === 'face' });
    const { file } = await filler.studio(at, scene, mode, size.width, size.height);
    return file;
  }
}

const noPlace = async (): Promise<string> => {
  throw new Error('This picture has no 3D place.');
};
