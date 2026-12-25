import { closedRoom, emptyView, greenPanorama, hash, holesOf, withPanorama, PANORAMA, type StageScene } from '../lib/stage';
import { panoramaRequest, ROOM_VIEW } from '../lib/prompts/picture';
import { newSeed, seedOfFilm, stateById, type Id } from '../model';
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
  const pano = await once(key, () => paintAround(ctx, owner, asset, state, seen, seed));
  return roomOf(stateById(ctx.project(), asset, state).state) ?? { ...seen, pano };
}

const paintCloser = ({ id, project, jobs, api }: Asking, owner: number | 'place', asset: Id, state: Id, room: Room): Promise<unknown> =>
  jobs.start({ kind: 'sharp', f: owner, img: room.i, asset, state, says: 'Painting the things of the place close up' }, () =>
    api.sharpGraph(id, { image: room.i, things: room.things, seed: seedOfFilm(project().film) }),
  );

/** Paints the panorama of a room, also when it has one. Its frames see the new walls when they are made again. */
export async function paintRoom({ film, toast, ...ctx }: Asking & MeasureContext, asset: Id, state: Id): Promise<void> {
  const was = roomOf(stateById(ctx.project(), asset, state).state);
  if (!was) return;
  await wholeRoom(ctx, 'place', asset, state, { ...was, pano: undefined }, was.pano ? newSeed() : undefined);
  if (!was.pano) return;
  const undo = () => void film.change('Undo painting the room', (p) => editState(p, asset, state, { room: { ...was } }));
  toast({ text: 'The whole room was painted again', undo });
}

async function paintAround({ id, project, jobs, api, resources }: Asking, owner: number | 'place', asset: Id, state: Id, room: Room, seed?: number): Promise<unknown> {
  const scene = sceneOf({ camera: START_CAMERA, format: undefined, cast: [], room, who: undefined, geo: undefined, walls: false, src: srcIn(api, id) });
  await resources.ready(scene);
  const at = stateById(project(), asset, state);
  const said = { look: at.state.look || at.asset.look || '', wear: at.state.wear ?? '' };
  const spec = { kind: 'pano' as const, f: owner, img: room.i, asset, state, says: 'Painting the whole room' };
  const key = `${room.i} ${room.shape} ${room.sharp ?? ''}`;
  return jobs.start(spec, async () => {
    const [green, missing] = greenPanorama(scene.place!, resources.picture(scene.place!.url)!);
    const view = await api.upload(id, 'camera', await png(green), `green-${hash(key)}.png`, true);
    const spots = await api.upload(id, 'camera', await png(missing), `missing-${hash(key)}.png`, true);
    return api.pictureGraph(id, panoramaRequest({ place: view, spots }, said, [PANORAMA.width, PANORAMA.height], seed ?? seedOfFilm(project().film)));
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
