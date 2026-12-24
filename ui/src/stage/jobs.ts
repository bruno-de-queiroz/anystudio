/* What needs a model: reading the shape of a place, finding where people stand and what is around them,
   a pose from words and the empty place from a moved camera. Nothing is asked again when it is known */
import { castOf, emptyView, facing, floorNear, freeSpot, hash, hiddenBy, inOrder, legsHidden, onFloor, plateKey, type Resources, type StageScene, type Who } from '../lib/stage';
import { newCanvas, context2d } from '../lib/stage/canvas';
import { ownJoints, POSE_LIBRARY, type Joints } from '../lib/poses';
import { formatSize, megapixels, sizeAt, type Project, type Resolved } from '../model';
import { busyWith, png, srcIn, type StageContext } from './context';
import { figureFields, setFrame } from './edits';
import {
  figureCm, placeRoom, roomOf, sceneOfFrame, stageFrame, stageResolved, type Room,
} from './scene';
import { dot, kindOf, listIn, markPeople, plain, spotWords } from './words';

/** The number of another try. */
export const roll = () => 1 + Math.floor(Math.random() * (2 ** 31 - 1));

/** Reads the 3D shape of a background's picture, unless the state has it. */
export async function readPlace(ctx: StageContext, frame: number, background: Resolved): Promise<Room | undefined> {
  const known = roomOf(background.state);
  if (known) return known;
  if (busyWith(ctx.jobs, frame, ['pic', 'look', 'place', 'where', 'pose'])) return undefined;
  const img = background.views[0]!.i;
  const spec = { kind: 'place' as const, f: frame, img, asset: background.asset.id, state: background.state.id, says: 'Reading the place' };
  const room = await ctx.jobs.start(spec, () => ctx.api.extractGraph(ctx.id, { image: img, known: [] }));
  return room as Room | undefined;
}

/** The people the vision model may still place: nobody who was set by hand, posed or placed before. */
function toPlace(p: Project, frame: number) {
  const who = stageFrame(p, frame)?.stage?.who ?? {};
  return stageResolved(p, frame).filter((r) => {
    const figure = who[r.asset.id];
    return r.asset.t === 'Character' && r.views[0]?.i && figure && !figure.hand && !figure.ph && !figure.said;
  });
}

/** Where the answer puts everybody who was asked about. */
export function placeSaid(room: Room, who: Who, asked: string[], names: (id: string) => string, answer: string): Who {
  const list = listIn(answer);
  const out: Who = { ...who };
  const taken = Object.entries(who).filter(([id, p]) => p.hand || !asked.includes(id)).map(([, p]): [number, number] => [p.x, p.z]);
  for (const id of asked) {
    const got = list.find((x) => String(x.name).toLowerCase() === names(id).toLowerCase());
    const figure = { ...out[id]!, said: 1 };
    if (!figure.ph) figure.ps = typeof got?.pose === 'string' && got.pose in POSE_LIBRARY ? got.pose : 'stand';
    out[id] = figure;
    if (figure.hand) continue;
    const box = got?.box;
    if (Array.isArray(box) && box.length === 4 && box.every(Number.isFinite)) {
      const spot = floorNear({ id: room.i, url: '', shapeUrl: '', cam: room.cam, geo: room.geo }, (box[0] + box[2]) / 2000, box[3] / 1000, taken);
      if (spot) {
        [figure.x, figure.z] = spot;
        figure.t = facing(room.cam, figure.x, figure.z);
      }
    }
    taken.push([figure.x, figure.z]);
  }
  return out;
}

const stepOf = (frame: number, seed: number | undefined) => `where:${frame}:${seed}`;

/**
 * Other places and poses for everybody, or for the chosen one, in one undo step. Gives that step;
 * undefined when nothing was found, and then all is as before.
 */
export async function whereAgain(ctx: StageContext, frame: number): Promise<number | undefined> {
  const p = ctx.project();
  const f = stageFrame(p, frame);
  const room = placeRoom(p, stageResolved(p, frame), f?.stage?.n);
  if (!room || !f?.stage || !(f.ask ?? '').trim()) return undefined;
  const people = stageResolved(p, frame).filter((r) => r.asset.t === 'Character' && f.stage!.who[r.asset.id]);
  const chosen = people.filter((r) => r.asset.id === f.stage!.sel);
  let who = { ...f.stage.who };
  const moved = (chosen.length ? chosen : people).map((r) => r.asset.id);
  for (const id of moved) {
    const { said: _said, hand: _hand, ph: _ph, j: _j, say: _say, ...rest } = who[id]!;
    who[id] = { ...rest, x: 99, z: 99 };
  }
  const place = { id: room.i, url: '', shapeUrl: '', cam: room.cam, geo: room.geo };
  for (const [n, id] of Object.keys(who).entries()) {
    if (!moved.includes(id)) continue;
    const [x, z] = freeSpot(place, who, n);
    who = { ...who, [id]: { ...who[id]!, x, z } };
  }
  const seed = roll();
  const { step } = ctx.film.change('Find other places', (q) => setFrame(q, frame, figureFields(q, frame, who)), { merge: stepOf(frame, seed) });
  try {
    if (await standWhere(ctx, frame, { seed, again: true })) return step;
  } catch (error) {
    ctx.film.undoStep(step);
    throw error;
  }
  ctx.film.undoStep(step);
  throw new Error('No other places to stand were found. Try again, or drag the people.');
}

/**
 * The vision model reads the text and says about where each new person stands, and in which pose.
 * `again`: asked for by a button, so it is one step back. False when nobody could be placed.
 */
export async function standWhere(ctx: StageContext, frame: number, o: { seed?: number; again?: boolean } = {}): Promise<boolean> {
  const p = ctx.project();
  const f = stageFrame(p, frame);
  const room = placeRoom(p, stageResolved(p, frame), f?.stage?.n);
  const people = toPlace(p, frame);
  const ask = (f?.ask ?? '').trim();
  if (!room || !ask || !people.length || busyWith(ctx.jobs, frame, ['where'])) return false;
  const who = f!.stage!.who;
  const body = {
    image: room.i,
    ask,
    poses: Object.entries(POSE_LIBRARY).map(([key, pose]) => [key, pose.name]),
    who: people.map((r) => {
      const figure = who[r.asset.id]!;
      return [r.asset.n, `${kindOf(r, figure.h)}, ${figureCm(figure)} cm tall`];
    }),
    seed: o.seed,
  };
  const spec = { kind: 'where' as const, f: frame, says: 'Placing everybody' };
  const answer = String((await ctx.jobs.start(spec, () => ctx.api.whereGraph(ctx.id, body))) ?? '');
  const now = stageFrame(ctx.project(), frame)?.stage;
  if (!now || now.n !== f!.stage!.n) return false;
  const asked = people.map((r) => r.asset.id).filter((id) => now.who[id]);
  if (!asked.length) return false;
  const names = (id: string) => people.find((r) => r.asset.id === id)!.asset.n;
  const placed = placeSaid(room, now.who, asked, names, answer);
  // going there by itself changes nothing in a picture that is up to date
  if (o.again) ctx.film.change('Find other places', (q) => setFrame(q, frame, figureFields(q, frame, placed)), { merge: stepOf(frame, o.seed) });
  else ctx.film.result((q) => (stageFrame(q, frame)?.stage ? setFrame(q, frame, { stage: { ...stageFrame(q, frame)!.stage!, who: placed } }) : q));
  return listIn(answer).length > 0;
}

export function spotKey(p: Project, scene: StageScene, res: Resources, W: number, H: number): string {
  if (!scene.place) return '';
  const film = p.film as { format?: string };
  return String(hash(JSON.stringify([
    plateKey(scene.place, scene.camera, String(film.format)),
    inOrder(castOf(scene, res, W, H).P).map((q) => [p.assets.find((a) => a.id === q.a.name)?.n, q.p.x, q.p.y, q.p.z, q.p.h]),
  ])));
}

/** What is around each person in the picture of the place, for the positions they have now. */
export async function nameSpots(ctx: StageContext, frame: number, place: string, W: number, H: number): Promise<void> {
  const p = ctx.project();
  const scene = sceneOfFrame(p, frame, srcIn(ctx.api, ctx.id));
  await ctx.resources.ready(scene);
  const people = inOrder(castOf(scene, ctx.resources, W, H).P);
  if (!scene.place || !people.length) return;
  const key = spotKey(p, scene, ctx.resources, W, H);
  if (stageFrame(p, frame)?.stage?.spots?.k === key || plain(scene, ctx.resources, people, W, H)) return;
  const picture = new Image();
  picture.src = ctx.api.fileSrc(ctx.id, place);
  await picture.decode();
  const marked = newCanvas(W, H);
  const g = context2d(marked);
  g.drawImage(picture, 0, 0, W, H);
  markPeople(g, scene, people, W, H);
  const numbers = (is: (q: (typeof people)[number]) => boolean) => people.flatMap((q, i) => (is(q) ? [i + 1] : []));
  const spec = { kind: 'where' as const, f: frame, says: 'Looking at what is around everybody' };
  const answer = await ctx.jobs.start(spec, async () =>
    ctx.api.spotsGraph(ctx.id, {
      image: place,
      marked: await ctx.api.upload(ctx.id, 'camera', await png(marked), `spots-${key}.png`, true),
      count: people.length,
      behind: numbers((q) => legsHidden(hiddenBy(scene, ctx.resources, q.p, W, H))),
      floor: numbers((q) => onFloor(scene, ctx.resources, q.p, W, H)),
    }),
  );
  const words = spotWords(String(answer ?? ''), people);
  ctx.film.result((q) => {
    const stage = stageFrame(q, frame)?.stage;
    return stage ? setFrame(q, frame, { stage: { ...stage, spots: { k: key, w: words } } }) : q;
  });
}

const POSE_NAMES = new Map(Object.entries(POSE_LIBRARY).map(([key, pose]) => [pose.name.toLowerCase(), key]));

/** A pose in words. A name of the list is ready; anything else is painted and read back as joints. */
export async function setPose(ctx: StageContext, frame: number, asset: string, text: string, again = false): Promise<boolean> {
  const figure = stageFrame(ctx.project(), frame)?.stage?.who[asset];
  const words = text.trim().replace(/\s+/g, ' ');
  if (!figure || !words) return false;
  const wear = (pose: Partial<Who[string]>, name: string) =>
    ctx.film.change(name, (p) => {
      const who = stageFrame(p, frame)?.stage?.who;
      if (!who?.[asset]) return p;
      const { j: _j, say: _say, ...rest } = who[asset];
      return setFrame(p, frame, figureFields(p, frame, { ...who, [asset]: { ...rest, ...pose, ph: 1 } }));
    });
  const ready = POSE_NAMES.get(words.toLowerCase());
  if (ready) {
    wear({ ps: ready }, 'Pose');
    return true;
  }
  if ((figure.j && figure.say === words && !again) || busyWith(ctx.jobs, frame, ['pose'])) return false;
  const body = { text: dot(words), seed: again ? roll() : hash(words) % 2 ** 31 };
  const spec = { kind: 'pose' as const, f: frame, says: 'Working out the pose' };
  const joints = await ctx.jobs.start(spec, () => ctx.api.poseGraph(ctx.id, body));
  if (stageFrame(ctx.project(), frame)?.stage?.who[asset]?.h !== figure.h) return false;
  if (!joints) throw new Error('This pose could not be read. Describe it in other words.');
  wear({ j: ownJoints(joints as Joints), say: words, ps: 'say' }, 'Pose');
  return true;
}

/** The text of the request that finishes an empty place, from the prompts. */
export type PlaceText = (project: Project, frame: number) => string;

/** The request that finishes the place from the camera of a frame. It uploads the view with its holes. */
export async function plateRequest(ctx: Omit<StageContext, 'jobs' | 'film'>, frame: number, placeText: PlaceText) {
  const p = ctx.project();
  const f = stageFrame(p, frame);
  const scene = sceneOfFrame(p, frame, srcIn(ctx.api, ctx.id));
  if (!scene.place) throw new Error('This frame has no place with a 3D shape.');
  await ctx.resources.ready(scene);
  const film = p.film as { format?: string; fmp?: number; pm?: string; seed?: number };
  const key = String(plateKey(scene.place, scene.camera, String(film.format)));
  const mp = Math.min(Number(film.fmp) || 2, megapixels(film.pm ?? 'qwen').at(-1)!);
  const [width, height] = sizeAt(formatSize(film.format), mp);
  const had = String(f?.stage?.plate?.k) === key;
  const seed = had ? roll() % 1_000_000 : Number.isInteger(film.seed) && film.seed! >= 0 ? film.seed! : 21;
  const view = await ctx.api.upload(ctx.id, 'camera', await png(emptyView(scene, ctx.resources, width, height)), `view-${key}.png`, true);
  const body = { view, place: scene.place.id, width, height, seed, prompt: placeText(p, frame) };
  return { body, key, ...(had ? { r: seed } : {}) };
}

/** Paints the empty place and gives its file; undefined when the job was stopped. */
export async function paintPlate(ctx: StageContext, frame: number, placeText: PlaceText): Promise<string | undefined> {
  const { body, key, r } = await plateRequest(ctx, frame, placeText);
  const spec = { kind: 'room' as const, f: frame, key, r, says: 'Finishing the place from this camera' };
  const file = await ctx.jobs.start(spec, () => ctx.api.pictureGraph(ctx.id, body));
  return file as string | undefined;
}
