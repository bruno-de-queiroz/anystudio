import { closedRoom, depthPanorama, depthView, emptyView, flatSides, aroundView, greenLeft, greenPanorama, hash, homeCam, holesOf, propBoxes, propCards, resized, roomPictures, seesFloor, goesOn, shownOf, spotsOver, stillThere, viewsInPanorama, windowsView, PANORAMA, type Camera, type RoomSize, type ScenePlace, type StageScene } from '../lib/stage';
import { cameraOf } from '../lib/prompts/asset-form';
import { clearedRequest, panoramaRequest, viewsInPanoramaRequest, type PictureRequest, type RoomSeen } from '../lib/prompts/picture';
import { seedAfter, seedOfFilm, stateById, type Id, type Project, type State } from '../model';
import { editState } from '../state';
import { measureSolids } from './bodies';
import { propsAsSeen } from './edits';
import { png, srcIn, type StageContext } from './context';
import type { MeasureContext } from './jobs';
import { roomOf, sceneOf, START_CAMERA, withProps, type Moves, type Room } from './scene';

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
  if (seen.things?.length && !seen.sharp && !seen.taken) {
    const sharp = await once(`${key} sharp`, () => paintCloser(ctx, owner, asset, state, room));
    seen = { ...seen, sharp };
  }
  if (!closedRoom(seen.geo)) return seen;
  const own = () => stateById(ctx.project(), asset, state).state;
  if (seen.taken) await measureSolids(ctx, own()).catch(() => {}); // one without a shape stays in the pictures
  const apart = apartIn(ctx.project(), asset, state);
  if (seen.pano && measured(seen, seen.laid ?? []) && !stale(seen, apart)) return seen;
  const pano = await once(`${key} ${apart}`, async () => {
    if (await clear(ctx, owner, asset, state, seen.i, seen.cam)) seen = { ...seen, pano: undefined, bare: undefined };
    if (roomOf(own())?.cleared?.[seen.i]) await measureView(ctx, asset, state, seen.i, seen.cam);
    if (!seen.geo.box!.ball) return paintBox(ctx, owner, asset, state, seed);
    const { cleared, depths } = roomOf(own()) ?? seen;
    const bare = seen.bare ?? seen.pano ?? (await paintAround(ctx, owner, asset, state, { ...seen, cleared, depths }, seed));
    return typeof bare === 'string' ? ((await paintViews(ctx, asset, state)) ?? bare) : bare;
  });
  return roomOf(own()) ?? { ...seen, pano };
}

/** The props of a scenario that can stand in it when its pictures do not show them: they were found in one of these, and their shape is known. */
function apartIn(p: Project, asset: Id, state: Id): Id[] {
  const room = withProps(p.assets, stateById(p, asset, state).state);
  return (room?.props ?? []).filter((prop) => prop.solid && room!.taken?.[prop.asset]).map((prop) => prop.asset);
}

const stale = (room: Room, apart: Id[]) => apart.some((id) => !room.without?.includes(id));

const MOST = 2_000_000; // pixels

/** Takes the props out of a picture of a room, when it shows any that were not taken out yet. */
async function clear({ id, project, jobs, api, resources }: Asking, owner: number | 'place', asset: Id, state: Id, img: string, cam: Camera): Promise<boolean> {
  const own = () => stateById(project(), asset, state).state;
  const room = withProps(project().assets, own())!;
  const was = room.cleared?.[img];
  const left = apartIn(project(), asset, state).filter((prop) => !was?.of.includes(prop));
  if (!left.length) return false;
  const src = srcIn(api, id);
  const scene = roomScene(room, src);
  await resources.ready(scene, [src(img), src(was?.i ?? img)]);
  const picture = pictureOf(resources);
  const { naturalWidth: w, naturalHeight: h } = picture(src(img));
  const seen = propBoxes(scene.place!, cam, w / h);
  let things = room.props!.flatMap(({ asset: prop, name }) => {
    const b = left.includes(prop) && (room.taken![prop]![img] ?? seen[prop]);
    return b ? [{ n: name.replace(/ \d+$/, ''), b }] : [];
  });
  if (was) {
    const there = stillThere(picture(src(img)), picture(src(was.i)), things.map((x) => x.b)); // the model paints something new where nothing is left to take out
    things = things.filter((_, i) => there[i]);
  }
  if (!things.length) return false;
  const k = Math.min(1, Math.sqrt(MOST / (w * h)));
  const [width, height] = [w, h].map((v) => Math.round((v * k) / 16) * 16) as [number, number];
  const spec = { kind: 'cleared' as const, f: owner, img: room.i, view: img, of: [...(was?.of ?? []), ...left], asset, state, says: 'Taking the props out of the place' };
  let from = was?.i ?? img;
  let seed = seedOfFilm(project().film);
  for (let tries = 0; things.length && tries < TRIES; tries++) {
    const file = await jobs.start(spec, async () => {
      const [full, spots] = spotsOver(picture(src(from)), things.map((x) => x.b), width, height);
      const key = hash(JSON.stringify([from, things]));
      const send = async (kind: string, canvas: HTMLCanvasElement) => api.upload(id, 'camera', await png(canvas), `${kind}-${key}.png`, true);
      const files = { place: await send('full', full), spots: await send('props', spots) };
      return api.pictureGraph(id, clearedRequest(files, things.map((x) => x.n), [width, height], seed));
    });
    if (typeof file !== 'string') throw new Error('The props were not taken out of the place.');
    from = file;
    seed = seedAfter(project().film, seed);
    await resources.ready(scene, [src(file)]);
    const left = stillThere(picture(src(img)), picture(src(file)), things.map((x) => x.b));
    things = things.filter((_, i) => left[i]);
  }
  return true;
}

/** The surface of a picture of a room, whose camera and size are known. */
async function measureView({ id, project, jobs, api }: Asking, asset: Id, state: Id, view: string, cam: Camera): Promise<void> {
  const room = roomOf(stateById(project(), asset, state).state)!;
  if (room.depths?.[view]) return;
  const spec = { kind: 'depth' as const, f: 'place' as const, img: room.i, view, cam, asset, state, says: 'Measuring a view of the place' };
  if (!(await jobs.start(spec, () => api.depthGraph(id, { image: room.cleared?.[view]?.i ?? view, cam, turn: room.geo.box!.a ?? 0 })))) throw new Error('A view of this place could not be measured.');
}

const measured = (room: Room, views: string[]) => views.every((i) => room.depths?.[i]);

const paintCloser = ({ id, project, jobs, api }: Asking, owner: number | 'place', asset: Id, state: Id, room: Room): Promise<unknown> =>
  jobs.start({ kind: 'sharp', f: owner, img: room.i, asset, state, says: 'Painting the things of the place close up' }, () =>
    api.sharpGraph(id, { image: room.i, things: room.things, seed: seedOfFilm(project().film) }),
  );

async function repaint({ film, toast, ...ctx }: Asking & MeasureContext, asset: Id, state: Id, text: string, paint: (ctx: Asking, was: Room) => Promise<unknown>, before = (was: Room): Room => was): Promise<void> {
  const now = () => roomOf(stateById(ctx.project(), asset, state).state);
  const was = now();
  if (!was) return;
  await paint(ctx, was);
  if (!was.pano || now()?.pano === was.pano) return;
  toast({ text, undo: () => void film.change('Undo painting the room', (p) => editState(p, asset, state, { room: { ...before(was) } })) });
}

/* the props get their shapes, and with them their exact places */
async function seat(ctx: Asking & MeasureContext, asset: Id, state: Id): Promise<void> {
  const own = () => stateById(ctx.project(), asset, state).state;
  await measureSolids(ctx, own()).catch(() => {});
  const first = roomOf(own())!;
  if (!first.taken || !closedRoom(first.geo) || first.geo.box!.ball) return;
  await clear(ctx, 'place', asset, state, first.i, first.cam);
  const { i, shape, cam, geo, taken, cleared, props = [] } = withProps(ctx.project().assets, own())!;
  const seen = props.flatMap(({ asset: id, solid, t, h, y }) => (solid && taken?.[id]?.[i] ? [[id, { solid, t, h, y, box: taken[id][i] }] as const] : []));
  if (!seen.length || !cleared?.[i]) return;
  const found = await ctx.api.seatProps(ctx.id, { room: { image: i, shape, empty: cleared[i].i, cam, box: geo.box }, props: Object.fromEntries(seen) });
  ctx.film.result((p) => propsAsSeen(p, asset, state, found));
}

/** Paints the panorama of a room, also when it has one. Its frames see the new walls when they are made again. */
export async function paintRoom(ctx: Asking & MeasureContext, asset: Id, state: Id): Promise<void> {
  await repaint(ctx, asset, state, 'The whole room was painted again', async (at, was) => {
    await seat(ctx, asset, state);
    return wholeRoom(at, 'place', asset, state, { ...was, pano: undefined, bare: undefined, laid: undefined, depths: undefined }, was.pano ? seedAfter(ctx.project().film, was.r) : undefined);
  });
}

/** After the props of a scenario have their sheets: its pictures and its panorama are painted without them, all at once. */
export async function emptyRoom(ctx: Asking & MeasureContext, asset: Id, state: Id): Promise<void> {
  const now = stateById(ctx.project(), asset, state).state;
  const room = roomOf(now);
  if (!room?.taken || !closedRoom(room.geo)) return;
  const withThem = ({ taken: _taken, ...was }: Room): Room => was;
  await repaint(ctx, asset, state, 'The props were taken out of the room', async (at, was) => {
    await seat(ctx, asset, state);
    if (stale(was, apartIn(ctx.project(), asset, state))) await wholeRoom(at, 'place', asset, state, was);
  }, withThem);
}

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

/* what was made of the room from another camera. One that did not move shows what the photo shows, whatever its words say. One with moved props has to be saved first */
const viewsOf = (state: State, room: Room) =>
  state.views.slice(1).flatMap((v) => {
    const from = cameraOf(v) as { cam?: Camera; i?: string; props?: Moves } | undefined;
    return from?.cam && from.i === room.i && !from.props && !homeCam(from.cam, room.cam) ? [{ i: v.i, cam: from.cam }] : [];
  });

/** The room as it was before a view from this camera was painted into it, to make that view again. */
export function withoutView(room: Room, state: State, cam: Camera): Room {
  const again = room.bare && !room.flat && viewsOf(state, room).some((v) => JSON.stringify(v.cam) === JSON.stringify(cam));
  return again ? { ...room, pano: room.bare, laid: [] } : room;
}

/** A view that is made again does not see its own picture, or its surfaces get rougher each time. */
export const withoutPicture = (place: ScenePlace, cam: Camera): ScenePlace => ({ ...place, views: place.views?.filter((v) => JSON.stringify(v.cam) !== JSON.stringify(cam)) });

const TRIES = 3;
const SHEETS = 4;
const SMALL = 0.005; // of the picture
const TINY = 0.0004;
const CUT = 0.3; // of a thing
const GONE = 0.8;

const pictureOf = (resources: Asking['resources']) => (url: string) => {
  const found = resources.picture(url);
  if (!found) throw new Error('A picture of this room could not be opened.');
  return found;
};

/** Paints the views of a room into its panorama, wall on wall and in the light of the room. */
async function paintViews(ctx: Asking, asset: Id, state: Id): Promise<string | undefined> {
  const { id, project, jobs, api, resources } = ctx;
  const now = () => stateById(project(), asset, state).state;
  const room = roomOf(now());
  const bare = room?.bare ?? room?.pano;
  if (!room || !bare || !closedRoom(room.geo)) return undefined;
  const views = viewsOf(now(), room);
  const laid = views.map((v) => v.i);
  const without = apartIn(project(), asset, state);
  if (String(laid) === String(room.laid ?? []) && (!laid.length || (measured(room, laid) && !stale(room, without)))) return room.pano;
  if (room.flat) return (await paintBox(ctx, 'place', asset, state, room.r)) as string | undefined;
  for (const { i: view, cam } of views) {
    await clear(ctx, 'place', asset, state, view, cam);
    await measureView(ctx, asset, state, view, cam);
  }
  const src = srcIn(api, id);
  const spec = { kind: 'pano' as const, f: 'place' as const, img: room.i, asset, state, bare, laid, without, says: 'Painting the views into the panorama' };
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

/** The panorama of a room with corners: each side is cut out of all its pictures and painted by itself. */
async function paintBox(ctx: Asking, owner: number | 'place', asset: Id, state: Id, seed = seedOfFilm(ctx.project().film)): Promise<unknown> {
  const { id, project, jobs, api } = ctx;
  const now = () => stateById(project(), asset, state).state;
  const views = viewsOf(now(), roomOf(now())!);
  for (const { i, cam } of views) {
    await clear(ctx, owner, asset, state, i, cam);
    await measureView(ctx, asset, state, i, cam);
  }
  const room = roomOf(now())!;
  const laid = views.map((v) => v.i);
  const { cam, geo } = roomScene({ ...room, laid }, (file) => file).place!;
  const pictures = [{ i: room.i, cam }, ...views].map(({ i, cam }) => ({ image: room.cleared?.[i]?.i ?? i, cam, ...(i !== room.i && { walls: room.depths?.[i]?.walls }) }));
  const spec = { kind: 'pano' as const, f: owner, img: room.i, asset, state, flat: true, laid, without: apartIn(project(), asset, state), r: seed, says: 'Painting the sides of the room' };
  return jobs.start(spec, () => api.roomGraph(id, { pictures, box: geo.box, seed }));
}

const roomScene = (room: Room, src: ReturnType<typeof srcIn>) =>
  sceneOf({ camera: START_CAMERA, format: undefined, cast: [], room, who: undefined, geo: undefined, walls: false, src });

type Pictures<T> = { place: T; spots: T; depth?: T };
type Ask = (files: Pictures<string>, said: { look: string; wear: string }, size: [number, number], seed: number) => PictureRequest;

async function paint({ id, project, api }: Pick<Asking, 'id' | 'project' | 'api'>, asset: Id, state: Id, pictures: Pictures<HTMLCanvasElement>, key: number | string, ask: Ask, seed?: number) {
  const send = async (kind: string, picture: HTMLCanvasElement) => api.upload(id, 'camera', await png(picture), `${kind}-${key}.png`, true);
  const files = { place: await send('green', pictures.place), spots: await send('missing', pictures.spots), ...(pictures.depth && { depth: await send('around', pictures.depth) }) };
  const at = stateById(project(), asset, state);
  const look = apartIn(project(), asset, state).length ? '' : at.state.look || at.asset.look || ''; // it may still name them
  const said = { look, wear: at.state.wear ?? '' };
  return api.pictureGraph(id, ask(files, said, [PANORAMA.width, PANORAMA.height], seed ?? seedOfFilm(project().film)));
}

async function paintAround({ id, project, jobs, api, resources }: Asking, owner: number | 'place', asset: Id, state: Id, room: Room, seed = seedOfFilm(project().film)): Promise<unknown> {
  const src = srcIn(api, id);
  const scene = roomScene(room, src);
  await resources.ready(scene);
  const picture = pictureOf(resources);
  const place = scene.place!;
  const photo = room.cleared?.[room.i]?.i ?? room.i;
  const spec = { kind: 'pano' as const, f: owner, img: room.i, asset, state, without: apartIn(project(), asset, state), says: 'Painting the whole room' };
  const key = hash(`${place.url} ${place.shapeUrl} ${room.sharp ?? ''} ${JSON.stringify(place.geo.box)}`);
  const ask = (r: number) => {
    const [green, spots] = greenPanorama(place, picture(place.url));
    return paint({ id, project, api }, asset, state, { place: green, spots, depth: depthPanorama(place) }, key, (files, _, ...rest) => panoramaRequest(files, photo, ...rest), r);
  };
  for (let k = 0, r = seed; k < TRIES; k++, r = seedAfter(project().film, r)) {
    const file = await jobs.start({ ...spec, r }, () => ask(r));
    if (typeof file !== 'string') return file;
    await resources.ready(scene, [src(file)]);
    if (!greenLeft(picture(src(file)))) return file;
  }
  throw new Error('A part of the room was left out. Paint it again.');
}

/* the edge of the picture that cuts off a good part of a thing */
const cutAt = (x: number, y: number, w: number, h: number, width: number, height: number) =>
  Object.entries({ left: -x / w, right: (x + w - width) / w, upper: -y / h, lower: (y + h - height) / h })
    .filter(([, part]) => part > CUT)
    .sort((a, b) => b[1] - a[1])[0];

type Card = Pick<ReturnType<typeof propCards>['cards'][number], 'prop' | 'x' | 'y' | 'w' | 'h'>;

/** The props that the words name, the large ones first. shown: the part of the picture that each of them covers. */
export const namedOf = (cards: Card[], shown: number[], width: number, height: number) =>
  cards
    .flatMap(({ prop, x, y, w, h }, k) => {
      const [cut, part = 0] = cutAt(x, y, w, h, width, height) ?? [];
      const large = shown[k]!;
      if (large <= SMALL && part > GONE) return []; // the model would paint all of it
      return [{ i: prop.id, n: prop.name.replace(/ \d+$/, ''), look: prop.look, at: (Math.max(0, x) + Math.min(width, x + w)) / 2 / width, cut, large }];
    })
    .sort((a, b) => b.large - a.large);

/** What the model needs to paint a closed room from the camera of the scene. */
export async function roomSeen({ id, api, resources }: Pick<StageContext, 'id' | 'api' | 'resources'>, scene: StageScene, name: string, width: number, height: number): Promise<RoomSeen> {
  await resources.ready(scene);
  const send = async (kind: string, canvas: HTMLCanvasElement) => api.upload(id, 'camera', await png(canvas), `${kind}-${name}.png`, true);
  const { cards } = propCards(scene.place!, resources, scene.camera, width, height);
  const windowed = windowsView(scene, resources, width, height);
  const [windows, ...shown] = shownOf([{ picture: windowed }, ...cards]) as [number, ...number[]];
  const seen = namedOf(cards, shown, width, height);
  const round = !!scene.place!.geo.box!.ball;
  const pictures = roomPictures(scene, resources, width / height);
  const flat = round ? undefined : flatSides(scene.place!, resources.picture(scene.place!.panoUrl!)!, scene.camera);
  const sheets = seen.filter((q) => q.large > SMALL).slice(0, SHEETS);
  return {
    props: sheets,
    small: seen.filter((q) => q.large > TINY && !sheets.includes(q)),
    windows: windows > SMALL ? goesOn(windowed) : undefined,
    depth: await send('depth', depthView(scene, resources, width, height)),
    round,
    ...(flat && { wall: await send('wall', flat.wall), ...(seesFloor(scene.place!.geo.box!, scene.camera, width / height) && { floor: await send('floor', flat.floor) }) }),
    look: await send('there', aroundView(scene, resources, width, height)),
    images: await Promise.all(pictures.map((v, k) => send(`seen-${k}`, v))),
    ...(!pictures.length && round && { photo: await send('photo', resources.photo(scene.place!) as HTMLCanvasElement) }),
  };
}

/** A place without a panorama from the camera of the scene: what is seen of it, where it has holes, and its picture. */
export async function emptyPlace({ id, api, resources }: Pick<StageContext, 'id' | 'api' | 'resources'>, scene: StageScene, name: string, width: number, height: number) {
  await resources.ready(scene);
  const view = emptyView(scene, resources, width, height);
  const spots = holesOf(view);
  const send = async (kind: string, canvas: HTMLCanvasElement) => api.upload(id, 'camera', await png(canvas), `${kind}-${name}.png`, true);
  return { view: await send('view', view), spots: await send('holes', spots), place: scene.place!.id };
}
