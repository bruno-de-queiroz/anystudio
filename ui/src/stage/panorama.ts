import { closedRoom, cornered, depthView, emptyView, flatSides, aroundView, hash, homeCam, holesOf, horizonAt, propBoxes, propCards, resized, roomPictures, seesFloor, goesOn, shownOf, spotsOver, stillPainted, stillThere, windowsView, type Camera, type Corner, type RoomSize, type ScenePlace, type Solid, type StageScene } from '../lib/stage';
import { cameraOf } from '../lib/prompts/asset-form';
import { clearedRequest, type RoomSeen } from '../lib/prompts/picture';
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
    await clear(ctx, owner, asset, state, seen.i, seen.cam);
    if (roomOf(own())?.cleared?.[seen.i]) await measureView(ctx, asset, state, seen.i, seen.cam);
    return paintBox(ctx, owner, asset, state, seed);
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

/** Takes the props out of a picture of a room, when it shows any that were not taken out yet. outlines: a picture with 1 where it shows the first of these props, and so on. */
async function clear({ id, project, jobs, api, resources }: Asking, owner: number | 'place', asset: Id, state: Id, img: string, cam: Camera, outlines?: { url: string; of: Id[] }): Promise<boolean> {
  const own = () => stateById(project(), asset, state).state;
  const room = withProps(project().assets, own())!;
  const was = room.cleared?.[img];
  const apart = apartIn(project(), asset, state);
  const left = outlines ? apart : apart.filter((prop) => !was?.of.includes(prop));
  if (!left.length) return false;
  const src = srcIn(api, id);
  const scene = roomScene(room, src);
  await resources.ready(scene, [src(img), src(was?.i ?? img), ...(outlines ? [outlines.url] : [])]);
  const picture = pictureOf(resources);
  const { naturalWidth: w, naturalHeight: h } = picture(src(img));
  const seen = propBoxes(scene.place!, cam, w / h);
  let things = room.props!.flatMap(({ asset: prop, name }) => {
    const b = left.includes(prop) && (room.taken![prop]![img] ?? seen[prop]);
    return b ? [{ id: prop, n: name.replace(/ \d+$/, ''), b }] : [];
  });
  const leftIn = (file: string) => {
    const [before, after] = [picture(src(img)), picture(src(file))];
    const painted = outlines && stillPainted(before, after, picture(outlines.url), things.map((x) => outlines.of.indexOf(x.id) + 1), things.map((x) => x.b));
    const there = stillThere(before, after, things.map((x) => x.b));
    return things.filter((_, i) => painted?.[i] ?? there[i]);
  };
  if (was) things = leftIn(was.i); // the model paints something new where nothing is left to take out
  if (!things.length) return false;
  const k = Math.min(1, Math.sqrt(MOST / (w * h)));
  const [width, height] = [w, h].map((v) => Math.round((v * k) / 16) * 16) as [number, number];
  const spec = { kind: 'cleared' as const, f: owner, img: room.i, view: img, of: [...new Set([...(was?.of ?? []), ...left])], asset, state, says: 'Taking the props out of the place' };
  let from = was?.i ?? img;
  let seed = seedOfFilm(project().film);
  for (let tries = 0; things.length && tries < TRIES; tries++) {
    const file = await jobs.start(spec, async () => {
      const [full, spots] = spotsOver(picture(src(from)), things.map((x) => x.b), width, height);
      const key = hash(JSON.stringify([from, things.map(({ n, b }) => ({ n, b }))]));
      const send = async (kind: string, canvas: HTMLCanvasElement) => api.upload(id, 'camera', await png(canvas), `${kind}-${key}.png`, true);
      const files = { place: await send('full', full), spots: await send('props', spots) };
      return api.pictureGraph(id, clearedRequest(files, things.map((x) => x.n), [width, height], seed));
    });
    if (typeof file !== 'string') throw new Error('The props were not taken out of the place.');
    from = file;
    seed = seedAfter(project().film, seed);
    await resources.ready(scene, [src(file)]);
    things = leftIn(file);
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

const asOnSheet = ({ by: [wide, deep] = [1, 1], ...solid }: Solid): Solid => ({ ...solid, wide: solid.wide / wide, deep: solid.deep / deep });

/* the props get their shapes, and with them their exact places */
async function seat(ctx: Asking & MeasureContext, asset: Id, state: Id): Promise<void> {
  const own = () => stateById(ctx.project(), asset, state).state;
  await measureSolids(ctx, own()).catch(() => {});
  const first = roomOf(own())!;
  if (!first.taken || !closedRoom(first.geo) || first.geo.box!.ball) return;
  const { i, shape, cam, geo, taken, props = [] } = withProps(ctx.project().assets, own())!;
  const seen = props.flatMap(({ asset: id, name, solid, y }) => {
    const box = taken?.[id]?.[i];
    return solid && box ? [[id, { name: name.replace(/ \d+$/, ''), solid: asOnSheet(solid), y, box }] as const] : [];
  });
  if (!seen.length) return;
  const things = Object.fromEntries(seen);
  const spec = { kind: 'outlines' as const, f: 'place' as const, asset, state, says: 'Finding the outlines of the props' };
  const outlines = await ctx.jobs.start(spec, () => ctx.api.outlinesGraph(ctx.id, { image: i, props: Object.values(things).map(({ name, box }) => ({ name, box })) })).catch((e: Error) => {
    ctx.toast({ text: e.message, bad: true }); // their boxes have to do
    return '';
  });
  if (outlines === undefined) throw new Error('The props were not measured.');
  await clear(ctx, 'place', asset, state, i, cam, outlines ? { url: `data:image/png;base64,${outlines}`, of: Object.keys(things) } : undefined);
  const empty = roomOf(own())?.cleared?.[i]?.i;
  if (!empty) return;
  const found = await ctx.jobs.during({ ...spec, says: 'Placing the props' }, () => ctx.api.seatProps(ctx.id, { room: { image: i, shape, empty, cam, box: geo.box }, props: things, outlines }));
  ctx.film.result((p) => propsAsSeen(p, asset, state, found));
}

/** Paints the panorama of a closed room, also when it has one. Its frames see the new walls when they are made again. */
export async function paintRoom(ctx: Asking & MeasureContext, asset: Id, state: Id): Promise<void> {
  await repaint(ctx, asset, state, 'The whole room was painted again', async (at, was) => {
    if (!closedRoom(was.geo)) return undefined;
    await seat(ctx, asset, state);
    return wholeRoom(at, 'place', asset, state, { ...was, pano: undefined, laid: undefined, depths: undefined }, was.pano ? seedAfter(ctx.project().film, was.r) : undefined);
  });
}

/** After the props of a scenario have their sheets: its pictures and its panorama are painted without them, all at once. */
export async function emptyRoom(ctx: Asking & MeasureContext, asset: Id, state: Id): Promise<void> {
  const now = stateById(ctx.project(), asset, state).state;
  const room = roomOf(now);
  if (!room?.taken || !closedRoom(room.geo)) return;
  const withThem = ({ taken: _taken, ...was }: Room): Room => was;
  await repaint(ctx, asset, state, 'The props were taken out of the room', async (at, was) => {
    await measureSolids(ctx, now).catch(() => {});
    if (!stale(was, apartIn(ctx.project(), asset, state))) return;
    await seat(ctx, asset, state);
    await wholeRoom(at, 'place', asset, state, was);
  }, withThem);
}

/** Gives the place of a scenario another size or shape, or the corners that somebody set, and paints it all around again. */
export const shapeRoom = (ctx: Asking & MeasureContext, asset: Id, state: Id, to: RoomSize | Corner[]): Promise<void> =>
  repaint(ctx, asset, state, 'The place has its new shape', (at, was) => {
    const room = { ...was, geo: { ...was.geo, box: Array.isArray(to) ? cornered(was.geo.box!, was.cam, to) : resized(was.geo.box!, was.cam, to) } };
    ctx.film.change('Change the size of the place', (p) => editState(p, asset, state, { room }));
    return wholeRoom(at, 'place', asset, state, { ...room, pano: undefined, laid: undefined, depths: undefined });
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

/** Paints the panorama of a room again when other views were made of it than it has. */
async function paintViews(ctx: Asking, asset: Id, state: Id): Promise<unknown> {
  const now = stateById(ctx.project(), asset, state).state;
  const room = roomOf(now);
  if (!room?.pano || !closedRoom(room.geo)) return undefined;
  const laid = viewsOf(now, room).map((v) => v.i);
  if (String(laid) === String(room.laid ?? []) && (!laid.length || (measured(room, laid) && !stale(room, apartIn(ctx.project(), asset, state))))) return room.pano;
  return paintBox(ctx, 'place', asset, state, room.r);
}

/** The panorama of a place: a room is cut open and laid flat, an open place goes all the way around. All its pictures are in it. */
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
  const spec = { kind: 'pano' as const, f: owner, img: room.i, asset, state, box: JSON.stringify(room.geo.box), flat: !geo.box!.ball, laid, without: apartIn(project(), asset, state), r: seed, says: geo.box!.ball ? 'Painting the place all around' : 'Painting the sides of the room' };
  return jobs.start(spec, () => api.roomGraph(id, { pictures, box: geo.box, seed }));
}

const roomScene = (room: Room, src: ReturnType<typeof srcIn>) =>
  sceneOf({ camera: START_CAMERA, format: undefined, cast: [], room, who: undefined, geo: undefined, walls: false, src });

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
    windows: !round && windows > SMALL ? goesOn(windowed) : undefined,
    depth: await send('depth', depthView(scene, resources, width, height)),
    round,
    ...(flat && { wall: await send('wall', flat.wall), ...(seesFloor(scene.place!.geo.box!, scene.camera, width / height) && { floor: await send('floor', flat.floor) }) }),
    look: await send('there', aroundView(scene, resources, width, height)),
    images: await Promise.all(pictures.map((v, k) => send(`seen-${k}`, v))),
    ...(!pictures.length && round && { horizon: horizonAt(scene.camera, width / height), photo: await send('photo', resources.photo(scene.place!) as HTMLCanvasElement) }),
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
