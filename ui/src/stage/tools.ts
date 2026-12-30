import type { Stage } from '../make/tools';
import type { Resolved } from '../model';
import type { FinishContext } from '../state';
import { cameraIn, propsInPicture, propsInScenario } from './edits';
import { weakSheet } from './bodies';
import { emptyRoom } from './panorama';
import { applyScene, cameraKnown, swapScene } from './apply';
import { busyWith, serverApi, stageResources, type StageApi } from './context';
import { plateRequest, type PlaceText } from './jobs';
import { fitPlace } from './measured';
import { backgroundOf, heightOf, roomOf, stageFrame, stageResolved } from './scene';
import { kindOf } from '../lib/prompts/shared';
import type { Resources } from '../lib/stage';

/** Who may be in the picture, in words: with their pictures beside it, the model is less exact about where they are. */
const peopleOf = (cast: Resolved[]) =>
  cast.filter((r) => r.asset.t === 'Character').map((r) => [r.asset.n, kindOf(r, heightOf(r)).replace(/^an? /, '')]);

export interface StageToolsOptions {
  placeText: PlaceText;
  api?: StageApi;
  resources?: () => Resources;
}

export function readScene(frame: number, context: Pick<FinishContext, 'id' | 'project' | 'jobs'>, api: StageApi, again?: { seed: number; search?: boolean }): Promise<unknown> | undefined {
  const p = context.project();
  const f = stageFrame(p, frame);
  if (!f?.img || busyWith(context.jobs, frame, ['look'])) return undefined;
  const cast = stageResolved(p, frame);
  const background = backgroundOf(cast);
  const room = background && roomOf(background.state);
  if (!again && f.seen === f.img && (!room || f.at?.img === f.img)) return undefined;
  const search = room && (again?.search || !cameraKnown(p, f.img, background.asset.id));
  const body = { image: f.img, known: [], people: peopleOf(cast), seed: again?.seed, ...(search && { room: { i: room.i, shape: room.shape, cam: room.cam } }) };
  return context.jobs.start({ kind: 'look' as const, f: frame, img: f.img, auto: true }, () => api.extractGraph(context.id, body));
}

export function createStageTools({ placeText, api = serverApi, resources = stageResources }: StageToolsOptions): Stage {
  return {
    applyScene,
    swapScene,
    fitPlace,
    propsInPicture: (project, frame) => propsInPicture(project, frame),
    propsInScenario,
    cameraIn,
    emptyRoom: (context, asset, state) => emptyRoom({ ...context, api, resources: resources() }, asset, state),
    weakSheet: (context, asset, state) => weakSheet({ ...context, api }, asset, state),
    readScene(frame, context, again) {
      readScene(frame, context, api, again ? { seed: 0 } : undefined)?.catch((e: unknown) => {
        const why = e instanceof Error ? e.message : String(e);
        context.toast({ text: `The picture is in, but its 3D scene could not be updated. ${why}`, bad: true });
      });
    },
    place(film, frame) {
      if (!film.work) throw new Error('This place cannot be painted from here.');
      const { project, jobs } = film.work;
      return plateRequest({ id: film.id, project, jobs, api, resources: resources() }, frame, placeText);
    },
  };
}
