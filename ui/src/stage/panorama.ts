import { closedRoom, depthPanorama, depthView, draftView, emptyView, greenLeft, greenPanorama, hash, homeCam, holesOf, propCards, resized, roomPictures, viewsInPanorama, withPanorama, PANORAMA, type Camera, type RoomSize, type StageScene } from '../lib/stage';
import { cameraOf } from '../lib/prompts/asset-form';
import { panoramaRequest, ROOM_VIEW, viewsInPanoramaRequest, type PictureRequest, type RoomSeen } from '../lib/prompts/picture';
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
  const key = `${ctx.id} ${room.i} ${room.shape} ${JSON.stringify(room.geo.box)}`;
  let seen = room;
  if (seen.things?.length && !seen.sharp) {
    const sharp = await once(`${key} sharp`, () => paintCloser(ctx, owner, asset, state, room));
    seen = { ...seen, sharp };
  }
  if (!closedRoom(seen.geo) || (seen.pano && measured(seen, seen.laid ?? []))) return seen;
  const pano = await once(key, async () => {
    const bare = seen.bare ?? seen.pano ?? (await paintAround(ctx, owner, asset, state, seen, seed));
    return typeof bare === 'string' ? ((await paintViews(ctx, asset, state)) ?? bare) : bare;
  });
  return roomOf(stateById(ctx.project(), asset, state).state) ?? { ...seen, pano };
}

const measured = (room: Room, views: string[]) => views.every((i) => room.depths?.[i]);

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
    wholeRoom(at, 'place', asset, state, { ...was, pano: undefined, bare: undefined, laid: undefined, depths: undefined }, was.pano ? newSeed() : undefined),
  );

/** Gives the place of a scenario another size or shape, and paints it all around again. */
export const shapeRoom = (ctx: Asking & MeasureContext, asset: Id, state: Id, size: RoomSize): Promise<void> =>
  repaint(ctx, asset, state, 'The place has its new size', (at, was) => {
    const room = { ...was, geo: { ...was.geo, box: resized(was.geo.box!, was.cam, size) } };
    ctx.film.change('Change the size of the place', (p) => editState(p, asset, state, { room }));
    return wholeRoom(at, 'place', asset, state, { ...room, pano: undefined, bare: undefined, laid: undefined, depths: undefined });
  });

/** After a view was saved: the panorama has it too. */
export const keepViews = (ctx: Asking & MeasureContext, asset: Id, state: Id): Promise<void> =>
  repaint(ctx, asset, state, 'The view was painted into the panorama', (at) => paintViews(at, asset, state));

/* what was made of the room from another camera. One that did not move shows what the photo shows, whatever its words say */
const viewsOf = (state: State, room: Room) =>
  state.views.slice(1).flatMap((v) => {
    const from = cameraOf(v) as { cam?: Camera; i?: string } | undefined;
    return from?.cam && from.i === room.i && !homeCam(from.cam, room.cam) ? [{ i: v.i, cam: from.cam }] : [];
  });

/** The room as it was before a view from this camera was painted into it, to make that view again. */
export function withoutView(room: Room, state: State, cam: Camera): Room {
  const again = room.bare && viewsOf(state, room).some((v) => JSON.stringify(v.cam) === JSON.stringify(cam));
  return again ? { ...room, pano: room.bare, laid: [] } : room;
}

const TRIES = 3;
const SHEETS = 4;
const SMALL = 0.015; // of the picture

const pictureOf = (resources: Asking['resources']) => (url: string) => {
  const found = resources.picture(url);
  if (!found) throw new Error('A picture of this room could not be opened.');
  return found;
};

/** Paints the views of a room into its panorama, wall on wall and in the light of the room. */
async function paintViews({ id, project, jobs, api, resources }: Asking, asset: Id, state: Id): Promise<string | undefined> {
  const now = () => stateById(project(), asset, state).state;
  const room = roomOf(now());
  const bare = room?.bare ?? room?.pano;
  if (!room || !bare || !closedRoom(room.geo)) return undefined;
  const views = viewsOf(now(), room);
  const laid = views.map((v) => v.i);
  if (String(laid) === String(room.laid ?? []) && measured(room, laid)) return room.pano;
  for (const { i: view, cam } of views) {
    if (room.depths?.[view]) continue;
    const spec = { kind: 'depth' as const, f: 'place' as const, img: room.i, view, cam, asset, state, says: 'Measuring a view of the place' };
    if (!(await jobs.start(spec, () => api.depthGraph(id, { image: view, cam, turn: room.geo.box!.a ?? 0 })))) throw new Error('A view of this place could not be measured.');
  }
  const src = srcIn(api, id);
  const spec = { kind: 'pano' as const, f: 'place' as const, img: room.i, asset, state, bare, laid, says: 'Painting the views into the panorama' };
  const file = await jobs.start(spec, async () => {
    const seen = roomOf(now()) ?? room;
    const { place, ...scene } = roomScene({ ...seen, laid }, src);
    await resources.ready({ ...scene, place }, [src(bare)]);
    const picture = pictureOf(resources);
    const pictures = viewsInPanorama(place!, picture(place!.url), picture(src(bare)), (place!.views ?? []).map((v) => ({ ...v, photo: picture(v.url), shape: resources.shape(v.shapeUrl) ?? undefined })));
    return paint({ id, project, api }, asset, state, { place: pictures[0], spots: pictures[1] }, hash([bare, ...laid, ...laid.map((i) => seen.depths?.[i]?.shape)].join(' ')), viewsInPanoramaRequest);
  });
  return typeof file === 'string' ? file : undefined;
}

const roomScene = (room: Room, src: ReturnType<typeof srcIn>) =>
  sceneOf({ camera: START_CAMERA, format: undefined, cast: [], room, who: undefined, geo: undefined, walls: false, src });

type Pictures<T> = { place: T; spots: T; depth?: T };
type Ask = (files: Pictures<string>, said: { look: string; wear: string }, size: [number, number], seed: number) => PictureRequest;

async function paint({ id, project, api }: Pick<Asking, 'id' | 'project' | 'api'>, asset: Id, state: Id, pictures: Pictures<HTMLCanvasElement>, key: number | string, ask: Ask, seed?: number) {
  const send = async (kind: string, picture: HTMLCanvasElement) => api.upload(id, 'camera', await png(picture), `${kind}-${key}.png`, true);
  const files = { place: await send('green', pictures.place), spots: await send('missing', pictures.spots), ...(pictures.depth && { depth: await send('around', pictures.depth) }) };
  const at = stateById(project(), asset, state);
  const said = { look: at.state.look || at.asset.look || '', wear: at.state.wear ?? '' };
  return api.pictureGraph(id, ask(files, said, [PANORAMA.width, PANORAMA.height], seed ?? seedOfFilm(project().film)));
}

async function paintAround({ id, project, jobs, api, resources }: Asking, owner: number | 'place', asset: Id, state: Id, room: Room, seed?: number): Promise<unknown> {
  const src = srcIn(api, id);
  const scene = roomScene(room, src);
  await resources.ready(scene);
  const picture = pictureOf(resources);
  const place = scene.place!;
  const spec = { kind: 'pano' as const, f: owner, img: room.i, asset, state, says: 'Painting the whole room' };
  const key = hash(`${room.i} ${room.shape} ${room.sharp ?? ''} ${JSON.stringify(place.geo.box)}`);
  const [green, spots] = greenPanorama(place, picture(place.url));
  const pictures = { place: green, spots, depth: depthPanorama(place) };
  for (let k = 0; k < TRIES; k++) {
    const file = await jobs.start(spec, () =>
      paint({ id, project, api }, asset, state, pictures, key, (files, _, ...rest) => panoramaRequest(files, room.i, !!place.geo.box!.ball, ...rest), k ? newSeed() : seed),
    );
    if (typeof file !== 'string') return file;
    await resources.ready(scene, [src(file)]);
    if (!greenLeft(picture(src(file)))) return file;
  }
  throw new Error('A part of the room was left out. Paint it again.');
}

/** What the model needs to paint a closed room from the camera of the scene. */
export async function roomSeen({ id, api, resources }: Pick<StageContext, 'id' | 'api' | 'resources'>, scene: StageScene, name: string, width: number, height: number): Promise<RoomSeen> {
  await resources.ready(scene);
  const send = async (kind: string, canvas: HTMLCanvasElement) => api.upload(id, 'camera', await png(canvas), `${kind}-${name}.png`, true);
  const props = propCards(scene.place!, resources, scene.camera, width, height)
    .cards.map(({ prop, x, y, w, h }) => {
      const [from, to, top, end] = [Math.max(0, x), Math.min(width, x + w), Math.max(0, y), Math.min(height, y + h)];
      return { i: prop.id, n: prop.name.replace(/ \d+$/, ''), at: (from + to) / 2 / width, large: ((to - from) * (end - top)) / (width * height) };
    })
    .filter((q) => q.large > SMALL)
    .sort((a, b) => b.large - a.large)
    .slice(0, SHEETS);
  return {
    props,
    depth: await send('depth', depthView(scene, resources, width, height)),
    round: !!scene.place!.geo.box!.ball,
    draft: await send('blocks', draftView(scene, resources, width, height)),
    images: await Promise.all(roomPictures(scene, resources, width / height).map((v, k) => send(`seen-${k}`, v))),
  };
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
  const near = withPanorama(place, resources.photo(place)!, whole, scene.camera, view);
  return { view: await send('view', view), spots: await send('holes', spots), place: await send('near', near), prompt: ROOM_VIEW };
}
