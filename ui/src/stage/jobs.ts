import { hash, plateKey, type StageFigure } from '../lib/stage';
import { ownJoints, POSE_LIBRARY, type Joints } from '../lib/poses';
import { formatSize, megapixels, seedAfter, seedOfFilm, sizeAt, type Id, type Project, type Resolved } from '../model';
import { editState, type Toast } from '../state';
import { measureSolids } from './bodies';
import { busyWith, roll, srcIn, type StageContext } from './context';
import { figureFields, setFrame } from './edits';
import { fitPlace } from './measured';
import { emptyPlace, roomSeen, wholeRoom } from './panorama';
import { pinsIn, placeRoom, placeState, roomOf, sceneOfFrame, stageFrame, stageResolved, type Room } from './scene';
import { dot } from '../lib/prompts/shared';
import { assetFilm } from '../lib/prompts/asset-form';
import { roomRequest } from '../lib/prompts/picture';

export async function readPlace(ctx: StageContext, frame: number, background: Resolved): Promise<Room | undefined> {
  const known = roomOf(background.state);
  if (known) return known;
  if (busyWith(ctx.jobs, frame, ['pic', 'look', 'place', 'pose'])) return undefined;
  const img = background.views[0]!.i;
  const spec = { kind: 'place' as const, f: frame, img, asset: background.asset.id, state: background.state.id, says: 'Reading the place' };
  const room = await ctx.jobs.start(spec, () => ctx.api.extractGraph(ctx.id, { image: img, known: [], empty: true }));
  return room as Room | undefined;
}

export type MeasureContext = Pick<StageContext, 'id' | 'project' | 'film' | 'jobs' | 'api'> & { toast: (toast: Omit<Toast, 'id'>) => void };

/** Measures a place that is known already. The frames in it follow, see fitPlace. */
export async function measureAgain({ id, project, film, jobs, api, toast }: MeasureContext, owner: number | 'place', asset: Id, state: Id): Promise<Room | undefined> {
  const was = roomOf(project().assets.find((a) => a.id === asset)?.states.find((s) => s.id === state));
  if (!was || busyWith(jobs, owner, ['pic', 'look', 'place', 'pose', 'room', 'sharp', 'cleared', 'pano', 'depth', 'outlines'])) return undefined;
  const spec = { kind: 'place' as const, f: owner, img: was.i, asset, state, says: 'Measuring the place' };
  const room = await jobs.start(spec, () => api.extractGraph(id, { image: was.i, known: [], empty: true, seed: roll() }));
  if (!room) throw new Error('This place could not be measured, so it stays as it was.');
  const undo = () => void film.change('Undo measuring', (p) => fitPlace(p, editState(p, asset, state, { room: { ...was } }), asset, state));
  toast({ text: 'The place was measured again', undo });
  return room as Room;
}

const POSE_NAMES = new Map(Object.entries(POSE_LIBRARY).map(([key, pose]) => [pose.name.toLowerCase(), key]));

export type PoseContext = Pick<StageContext, 'id' | 'api' | 'jobs'>;

export async function poseFrom(ctx: PoseContext, owner: number | 'place', figure: StageFigure, text: string, again = false): Promise<StageFigure | undefined> {
  const words = text.trim().replace(/\s+/g, ' ');
  if (!words) return undefined;
  const { j, say, ...rest } = figure;
  const ready = POSE_NAMES.get(words.toLowerCase());
  if (ready) return { ...rest, ps: ready, ph: 1 };
  if ((j && say === words && !again) || busyWith(ctx.jobs, owner, ['pose'])) return undefined;
  const body = { text: dot(words), seed: again ? roll() : hash(words) % 2 ** 31 };
  const spec = { kind: 'pose' as const, f: owner, says: 'Working out the pose' };
  const joints = await ctx.jobs.start(spec, () => ctx.api.poseGraph(ctx.id, body));
  if (!joints) throw new Error('This pose could not be read. Describe it in other words.');
  return { ...rest, j: ownJoints(joints as Joints), say: words, ps: 'say', ph: 1 };
}

export async function setPose(ctx: StageContext, frame: number, asset: string, text: string, again = false): Promise<boolean> {
  const figure = stageFrame(ctx.project(), frame)?.stage?.who[asset];
  const posed = figure && (await poseFrom(ctx, frame, figure, text, again));
  if (!posed || stageFrame(ctx.project(), frame)?.stage?.who[asset]?.h !== figure.h) return false;
  const { j, say, ps, ph } = posed;
  ctx.film.change('Pose', (p) => {
    const who = stageFrame(p, frame)?.stage?.who;
    if (!who?.[asset]) return p;
    const { j: _j, say: _say, ...rest } = who[asset];
    return setFrame(p, frame, figureFields(p, frame, { ...who, [asset]: { ...rest, ps, ph, ...(j && { j, say }) } }));
  });
  return true;
}

export type PlaceText = (project: Project, frame: number) => string;

/** The place of a frame, all around when it is a closed room */
export async function frameRoom(ctx: Omit<StageContext, 'film'>, frame: number): Promise<Room | undefined> {
  const p = ctx.project();
  const cast = stageResolved(p, frame);
  const stage = stageFrame(p, frame)?.stage;
  const n = stage?.n;
  const room = placeRoom(p, cast, stage);
  if (!room || !n) return room;
  const state = placeState(p, cast, n)!;
  await measureSolids(ctx, { ...state, props: pinsIn(state, stage) }).catch(() => {}); // without its shape, a prop stays as the photo has it
  return wholeRoom(ctx, frame, n, state.id, room);
}

export async function plateRequest(ctx: Omit<StageContext, 'film'>, frame: number, placeText: PlaceText, wanted?: number) {
  await frameRoom(ctx, frame);
  const p = ctx.project();
  const f = stageFrame(p, frame);
  const scene = sceneOfFrame(p, frame, srcIn(ctx.api, ctx.id));
  if (!scene.place) throw new Error('This frame has no place with a 3D shape.');
  const film = p.film as { format?: string; fmp?: number; pm?: string; seed?: number; random?: boolean };
  const key = plateKey(scene.place, scene.camera, String(film.format));
  const mp = Math.min(Number(film.fmp) || 2, megapixels(film.pm ?? 'qwen').at(-1)!);
  const [width, height] = sizeAt(formatSize(film.format), mp);
  const plate = f?.stage?.plate;
  const had = plate?.k === key;
  const seed = wanted ?? (had ? seedAfter(film, plate.r) : seedOfFilm(film));
  const again = had ? { r: seed } : {};
  if (scene.place.pano) {
    const n = f!.stage!.n!;
    const seen = await roomSeen(ctx, scene, key, width, height);
    return { body: roomRequest(seen, dot(assetFilm(p, n).style), [width, height], seed), key, ...again };
  }
  const empty = await emptyPlace(ctx, scene, key, width, height);
  const body = { ...empty, width, height, seed, prompt: placeText(p, frame) };
  return { body, key, ...again };
}

export async function paintPlate(ctx: StageContext, frame: number, placeText: PlaceText, sent?: () => void, seed?: number): Promise<string | undefined> {
  const { body, key, r } = await plateRequest(ctx, frame, placeText, seed);
  const spec = { kind: 'room' as const, f: frame, key, r, says: 'Finishing the place from this camera' };
  const file = await ctx.jobs.start(spec, async () => {
    const graph = await ctx.api.pictureGraph(ctx.id, body);
    sent?.();
    return graph;
  });
  return file as string | undefined;
}
