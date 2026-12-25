import { closedRoom, emptyView, greenPanorama, hash, holesOf, viewsInPanorama, withPanorama, PANORAMA, type Camera, type StageScene } from '../lib/stage';
import { cameraOf } from '../lib/prompts/asset-form';
import { panoramaRequest, ROOM_VIEW, viewsInPanoramaRequest, type PictureRequest } from '../lib/prompts/picture';
import { newSeed, seedOfFilm, stateById, type Id, type State } from '../model';
import { editState } from '../state';
import { png, srcIn, type StageContext } from './context';
import type { MeasureContext } from './jobs';
import { roomOf, sceneOf, START_CAMERA, type Room } from './scene';

type Asking = Pick<StageContext, 'id' | 'project' | 'jobs' | 'api' | 'resources'>;

const going = new Map<string, Promise<unknown>>(); // frames of the same room wait for the same one

async function once(key: string, make: () => Promise<unknown>): Promise<string> {
  if (!going.has(key)) going.set(key, make().finally(() => going.delete(key)));
  const file = await going.get(key);
  if (typeof file !== 'string') throw new Error('The place was not painted.');
  return file;
}

/** Before another camera looks at a place, its things are painted close up once, and a closed room all around, so that every camera sees the same. */
export async function wholeRoom(ctx: Asking, owner: number | 'place', asset: Id, state: Id, room: Room, seed?: number): Promise<Room> {
  const key = `${ctx.id} ${room.i} ${room.shape}`;
  let seen = room;
  if (seen.things?.length && !seen.sharp) {
    const sharp = await once(`${key} sharp`, () => paintCloser(ctx, owner, asset, state, room));
    seen = { ...seen, sharp };
  }
  if (seen.pano || !closedRoom(seen.geo)) return seen;
  const pano = await once(key, async () => {
    const bare = await paintAround(ctx, owner, asset, state, seen, seed);
    return typeof bare === 'string' ? ((await paintViews(ctx, asset, state)) ?? bare) : bare;
  });
  return roomOf(stateById(ctx.project(), asset, state).state) ?? { ...seen, pano };
}

const paintCloser = ({ id, project, jobs, api }: Asking, owner: number | 'place', asset: Id, state: Id, room: Room): Promise<unknown> =>
  jobs.start({ kind: 'sharp', f: owner, img: room.i, asset, state, says: 'Painting the things of the place close up' }, () =>
    api.sharpGraph(id, { image: room.i, things: room.things, seed: seedOfFilm(project().film) }),
  );

async function repaint({ film, toast, ...ctx }: Asking & MeasureContext, asset: Id, state: Id, text: string, paint: (ctx: Asking, was: Room) => Promise<unknown>): Promise<void> {
  const now = () => roomOf(stateById(ctx.project(), asset, state).state);
  const was = now();
  if (!was) return;
  await paint(ctx, was);
  if (!was.pano || now()?.pano === was.pano) return;
  toast({ text, undo: () => void film.change('Undo painting the room', (p) => editState(p, asset, state, { room: { ...was } })) });
}

/** Paints the panorama of a room, also when it has one. Its frames see the new walls when they are made again. */
export const paintRoom = (ctx: Asking & MeasureContext, asset: Id, state: Id): Promise<void> =>
  repaint(ctx, asset, state, 'The whole room was painted again', (at, was) =>
    wholeRoom(at, 'place', asset, state, { ...was, pano: undefined, bare: undefined, laid: undefined }, was.pano ? newSeed() : undefined),
  );

/** After a view was saved: the panorama has it too. */
export const keepViews = (ctx: Asking & MeasureContext, asset: Id, state: Id): Promise<void> =>
  repaint(ctx, asset, state, 'The view was painted into the panorama', (at) => paintViews(at, asset, state));

/* what was made of the room from another camera */
const viewsOf = (state: State, room: Room) =>
  state.views.slice(1).flatMap((v) => {
    const from = cameraOf(v) as { cam?: Camera; i?: string } | undefined;
    return from?.cam && from.i === room.i ? [{ i: v.i, cam: from.cam }] : [];
  });

/** The room as it was before a view from this camera was painted into it, to make that view again. */
export function withoutView(room: Room, state: State, cam: Camera): Room {
  const again = room.bare && viewsOf(state, room).some((v) => JSON.stringify(v.cam) === JSON.stringify(cam));
  return again ? { ...room, pano: room.bare } : room;
}

/** Paints the views of a room into its panorama, in the light of the room. */
async function paintViews({ id, project, jobs, api, resources }: Asking, asset: Id, state: Id): Promise<string | undefined> {
  const at = stateById(project(), asset, state).state;
  const room = roomOf(at);
  const bare = room?.bare ?? room?.pano;
  if (!room || !bare || !closedRoom(room.geo)) return undefined;
  const views = viewsOf(at, room);
  const laid = views.map((v) => v.i);
  if (String(laid) === String(room.laid ?? [])) return room.pano;
  const src = srcIn(api, id);
  const spec = { kind: 'pano' as const, f: 'place' as const, img: room.i, asset, state, bare, laid, says: 'Painting the views into the panorama' };
  const file = await jobs.start(spec, async () => {
    const scene = roomScene(room, src);
    await resources.ready(scene, [bare, ...laid].map((i) => src(i)!));
    const picture = (i: string) => {
      const found = resources.picture(src(i)!);
      if (!found) throw new Error('A picture of this room could not be opened.');
      return found;
    };
    const pictures = viewsInPanorama(scene.place!, resources.picture(scene.place!.url)!, picture(bare), views.map((v) => ({ cam: v.cam, photo: picture(v.i) })));
    return paint({ id, project, api }, asset, state, pictures, hash([bare, ...laid].join(' ')), viewsInPanoramaRequest);
  });
  return typeof file === 'string' ? file : undefined;
}

const roomScene = (room: Room, src: ReturnType<typeof srcIn>) =>
  sceneOf({ camera: START_CAMERA, format: undefined, cast: [], room, who: undefined, geo: undefined, walls: false, src });

type Ask = (files: { place: string; spots: string }, said: { look: string; wear: string }, size: [number, number], seed: number) => PictureRequest;

async function paint({ id, project, api }: Pick<Asking, 'id' | 'project' | 'api'>, asset: Id, state: Id, [picture, missing]: HTMLCanvasElement[], key: number | string, ask: Ask, seed?: number) {
  const place = await api.upload(id, 'camera', await png(picture!), `green-${key}.png`, true);
  const spots = await api.upload(id, 'camera', await png(missing!), `missing-${key}.png`, true);
  const at = stateById(project(), asset, state);
  const said = { look: at.state.look || at.asset.look || '', wear: at.state.wear ?? '' };
  return api.pictureGraph(id, ask({ place, spots }, said, [PANORAMA.width, PANORAMA.height], seed ?? seedOfFilm(project().film)));
}

async function paintAround({ id, project, jobs, api, resources }: Asking, owner: number | 'place', asset: Id, state: Id, room: Room, seed?: number): Promise<unknown> {
  const scene = roomScene(room, srcIn(api, id));
  await resources.ready(scene);
  const spec = { kind: 'pano' as const, f: owner, img: room.i, asset, state, says: 'Painting the whole room' };
  const key = `${room.i} ${room.shape} ${room.sharp ?? ''}`;
  return jobs.start(spec, async () => {
    return paint({ id, project, api }, asset, state, greenPanorama(scene.place!, resources.picture(scene.place!.url)!), hash(key), panoramaRequest, seed);
  });
}

/** The empty place from the camera of the scene: what is seen of it, where it has holes, and the same place to look at. */
export async function emptyPlace({ id, api, resources }: Pick<StageContext, 'id' | 'api' | 'resources'>, scene: StageScene, name: string, width: number, height: number) {
  const place = scene.place!;
  const pano = place.panoUrl;
  await resources.ready(scene);
  const view = emptyView(scene, resources, width, height);
  const spots = holesOf(view);
  const send = async (kind: string, canvas: HTMLCanvasElement) => api.upload(id, 'camera', await png(canvas), `${kind}-${name}.png`, true);
  if (!pano) return { view: await send('view', view), spots: await send('holes', spots), place: place.id, prompt: '' };
  const whole = resources.picture(pano);
  if (!whole) throw new Error('The panorama of this room could not be opened.');
  const near = withPanorama(place, resources.picture(place.url)!, whole, scene.camera, view);
  return { view: await send('view', view), spots: await send('holes', spots), place: await send('near', near), prompt: ROOM_VIEW };
}
