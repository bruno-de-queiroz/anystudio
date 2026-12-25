import { closedRoom, emptyView, greenPanorama, hash, holesOf, withPanorama, PANORAMA, type StageScene } from '../lib/stage';
import { panoramaRequest, ROOM_VIEW } from '../lib/prompts/picture';
import { stateById, type Id } from '../model';
import { editState } from '../state';
import { png, roll, srcIn, type StageContext } from './context';
import type { MeasureContext } from './jobs';
import { roomOf, sceneOf, START_CAMERA, type Room } from './scene';

type Asking = Pick<StageContext, 'id' | 'project' | 'jobs' | 'api' | 'resources'>;

const going = new Map<string, Promise<unknown>>(); // frames of the same room wait for the same one

/** A closed room is painted all around once, so that every camera in it sees the same walls. Outdoors stays as it is. */
export async function wholeRoom(ctx: Asking, owner: number | 'place', asset: Id, state: Id, room: Room): Promise<Room> {
  if (room.pano || !closedRoom(room.geo)) return room;
  const key = `${ctx.id} ${room.i} ${room.shape}`;
  if (!going.has(key)) going.set(key, paintAround(ctx, owner, asset, state, room).finally(() => going.delete(key)));
  const pano = await going.get(key);
  if (typeof pano !== 'string') throw new Error('The room was not painted.');
  return roomOf(stateById(ctx.project(), asset, state).state) ?? { ...room, pano };
}

/** Paints the panorama of a room, also when it has one. Its frames see the new walls when they are made again. */
export async function paintRoom({ film, toast, ...ctx }: Asking & MeasureContext, asset: Id, state: Id): Promise<void> {
  const was = roomOf(stateById(ctx.project(), asset, state).state);
  if (!was) return;
  await wholeRoom(ctx, 'place', asset, state, { ...was, pano: undefined });
  if (!was.pano) return;
  const undo = () => void film.change('Undo painting the room', (p) => editState(p, asset, state, { room: { ...was } }));
  toast({ text: 'The whole room was painted again', undo });
}

async function paintAround({ id, project, jobs, api, resources }: Asking, owner: number | 'place', asset: Id, state: Id, room: Room): Promise<unknown> {
  const scene = sceneOf({ camera: START_CAMERA, format: undefined, cast: [], room, who: undefined, geo: undefined, walls: false, src: srcIn(api, id) });
  await resources.ready(scene);
  const at = stateById(project(), asset, state);
  const said = { look: at.state.look || at.asset.look || '', wear: at.state.wear ?? '' };
  const spec = { kind: 'pano' as const, f: owner, img: room.i, asset, state, says: 'Painting the whole room' };
  const key = `${room.i} ${room.shape}`;
  return jobs.start(spec, async () => {
    const [green, missing] = greenPanorama(scene.place!, resources.picture(scene.place!.url)!);
    const view = await api.upload(id, 'camera', await png(green), `green-${hash(key)}.png`, true);
    const spots = await api.upload(id, 'camera', await png(missing), `missing-${hash(key)}.png`, true);
    return api.pictureGraph(id, panoramaRequest({ view, spots }, room.i, said, [PANORAMA.width, PANORAMA.height], roll()));
  });
}

/** The empty place from the camera of the scene: what is seen of it, where it has holes, and the same place to look at. */
export async function emptyPlace({ id, api, resources }: Pick<StageContext, 'id' | 'api' | 'resources'>, scene: StageScene, name: string, width: number, height: number) {
  const place = scene.place!;
  const pano = place.pano && srcIn(api, id)(place.pano);
  if (pano) resources.picture(pano);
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
