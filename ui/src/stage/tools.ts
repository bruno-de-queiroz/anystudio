/* What Make and the finished jobs ask of the stage */
import type { Stage } from '../make/tools';
import type { Project } from '../model';
import type { FinishContext } from '../state';
import { applyScene } from './apply';
import { busyWith, serverApi, stageResources, type StageApi } from './context';
import { plateRequest, type PlaceText } from './jobs';
import { placeRoom, stageFrame, stageResolved } from './scene';
import type { Resources } from '../lib/stage';

/* how the picture model hears what a known asset is */
const KNOWN: Record<string, string> = { Character: 'person', Background: 'place', Prop: 'object' };
const MOST_KNOWN = 6;

/** The assets the reader of a picture should recognize: those of the frame first. */
export function knownFor(p: Project, frame: number) {
  const mine = new Set(stageResolved(p, frame).map((r) => r.asset.id));
  return p.assets
    .filter((a) => KNOWN[a.t] && a.states[0]?.views[0]?.i)
    .sort((a, b) => Number(mine.has(b.id)) - Number(mine.has(a.id)))
    .slice(0, MOST_KNOWN)
    .map((a) => ({ name: a.n, type: KNOWN[a.t], image: a.states[0]!.views[0]!.i }));
}

export interface StageToolsOptions {
  /** The text that goes with the request for an empty place. */
  placeText: PlaceText;
  api?: StageApi;
  resources?: () => Resources;
}

/**
 * Reads camera and people from the frame's picture into its 3D scene. A picture that was read, or one in a
 * real place, is not read again; `again` asks for another try.
 */
export function readScene(frame: number, context: Pick<FinishContext, 'id' | 'project' | 'jobs'>, api: StageApi, again?: { seed: number }): Promise<unknown> | undefined {
  const p = context.project();
  const f = stageFrame(p, frame);
  if (!f?.img || (!again && (f.seen === f.img || placeRoom(p, stageResolved(p, frame), f.stage?.n)))) return undefined;
  if (busyWith(context.jobs, frame, ['look'])) return undefined;
  const spec = { kind: 'look' as const, f: frame, img: f.img, auto: true };
  return context.jobs.start(spec, () => api.extractGraph(context.id, { image: f.img, known: knownFor(p, frame), seed: again?.seed }));
}

export function createStageTools({ placeText, api = serverApi, resources = stageResources }: StageToolsOptions): Stage {
  return {
    applyScene,
    readScene(frame, context) {
      readScene(frame, context, api)?.catch((e: unknown) => {
        const why = e instanceof Error ? e.message : String(e);
        context.toast({ text: `The picture is in, but its 3D scene could not be updated. ${why}`, bad: true });
      });
    },
    place: (film, frame) => plateRequest({ id: film.id, project: () => film.project, api, resources: resources() }, frame, placeText),
  };
}
