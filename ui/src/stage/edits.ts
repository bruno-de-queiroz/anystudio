import { cameraOf } from '../lib/prompts/asset-form';
import { liesFlat } from '../lib/prompts/shared';
import { lensOf, ownJoints, type Joints } from '../lib/poses';
import { facing, flatFigures, fromWall, putAll, putOn, pinOf, standAt, type RoomBoxGeo, type StageFigure, type Who } from '../lib/stage';
import { ASSET_FORMAT, formatSize, link, unlink, type Asset, type Id, type Project, type State } from '../model';
import { editState } from '../state';
import {
  backgroundOf, heightOf, inFirstState, pinsIn, placeRoom, placeState, roomOf, sameSpot, sceneOfFrame, stageFrame, stageResolved, standersOf, START_CAMERA, withProps,
  type Cam, type StageData, type StageFrame,
} from './scene';

export function setFrame(p: Project, id: number, fields: Partial<StageFrame>): Project {
  return { ...p, frames: p.frames.map((f) => (f.id === id ? { ...f, ...fields } : f)) };
}

function flat(stage: StageData, real: boolean): Partial<StageFrame> {
  return real ? { stage } : { stage: { ...stage, mine: 1 }, figs: flatFigures(stage.who) };
}

export function figureFields(p: Project, frame: number, who: Who, more: Partial<StageData> = {}): Partial<StageFrame> {
  const f = stageFrame(p, frame)!;
  const real = !!placeRoom(p, stageResolved(p, frame), f.stage);
  return { ...flat({ ...f.stage!, ...more, who }, real), ...(f.img && { old: true }) };
}

/** The figures of a frame without the props of its scenario that stand where they stand there. */
export function movedIn(p: Project, frame: number, who: Who): Who {
  const pins = (placeState(p, stageResolved(p, frame), stageFrame(p, frame)?.stage?.n)?.props ?? {}) as Who;
  return Object.fromEntries(Object.entries(who).filter(([id, figure]) => !figure.pin || figure.s || !pins[id] || !sameSpot(figure, pins[id])));
}

/** A prop is not in this frame. The scenario keeps its own. */
export function propOut(p: Project, frame: number, prop: Id): Project {
  const there = arrange(p, frame);
  const stage = stageFrame(there, frame)!.stage!;
  const { [prop]: _gone, ...who } = stage.who;
  const fields = figureFields(there, frame, who, { out: { ...stage.out, [prop]: 1 }, sel: stage.sel === prop ? '' : stage.sel });
  return setFrame(unlink(there, { level: 'frame', id: frame }, prop), frame, fields);
}

/** A prop stands in the place of this frame, in a state that only this frame gives it. One that the scenario does not have is linked, and gets a free spot. */
export function propIn(p: Project, frame: number, prop: Id, state?: Id): Project {
  const arranged = arrange(p, frame);
  const f = stageFrame(arranged, frame)!;
  const scenario = placeState(arranged, stageResolved(arranged, frame), f.stage!.n);
  const own = !scenario?.props?.[prop];
  const there = own || (state && f.links.some((l) => l.a === prop)) ? link(arranged, { level: 'frame', id: frame }, prop, state) : arranged;
  const linked = own ? stageResolved(there, frame).find((r) => r.asset.id === prop)! : undefined;
  const { [prop]: _back, ...out } = f.stage!.out ?? {};
  const pins = pinsIn(scenario, { ...f.stage!, out });
  const pin = pins[prop] ?? putOn({ ...sceneOfFrame(there, frame, (file) => file), who: { ...f.stage!.who, ...pins } }, prop, heightOf(linked!))[prop]!;
  const s = state ?? linked?.state.id;
  return setFrame(there, frame, figureFields(there, frame, movedIn(there, frame, { ...f.stage!.who, [prop]: { ...pin, pin: 1, ...(s && { s }) } }), { out, sel: prop }));
}

export function syncHeights(p: Project): Project {
  let out = p;
  for (const f of p.frames as StageFrame[]) {
    if (!f.stage) continue;
    let who = f.stage.who;
    for (const r of stageResolved(p, f.id)) {
      const figure = who[r.asset.id];
      const h = figure && heightOf(r);
      if (figure && figure.h !== h) who = { ...who, [r.asset.id]: { ...figure, h: h! } };
    }
    if (who === f.stage.who) continue;
    const real = !!placeRoom(p, stageResolved(p, f.id), f.stage);
    const fields = f.stage.mine ? flat({ ...f.stage, who }, real) : { stage: { ...f.stage, who } };
    out = setFrame(out, f.id, { ...fields, ...(f.img && { old: true }) });
  }
  return out;
}

const POSE_KEYS = ['ps', 'ph', 'j', 'say'] as const;

function wearPose(figure: StageFigure, was: StageFigure | undefined): StageFigure {
  if (!was) return figure;
  const kept = Object.fromEntries(POSE_KEYS.filter((k) => was[k] != null).map((k) => [k, was[k]]));
  return { ...figure, ...kept };
}

const dressed = (who: Who, was: Who): Who => Object.fromEntries(Object.entries(who).map(([id, figure]) => [id, wearPose(figure, was[id])]));

function everybody(p: Project, frame: number, stage: StageData): Who {
  const cast = stageResolved(p, frame);
  const room = placeRoom(p, cast, stage);
  const heights = new Map(cast.map((r) => [r.asset.id, heightOf(r)]));
  return putAll(
    {
      place: room ? { id: room.i, url: '', shapeUrl: '', cam: room.cam, geo: room.geo } : null,
      camera: stageFrame(p, frame)!.cam ?? START_CAMERA,
      who: stage.who,
      cast: standersOf(cast, !!room, (file) => file),
    },
    stage.out ?? {},
    (a) => heights.get(a.name)!,
  );
}

export function asInPicture(p: Project, frame: StageFrame, who: Who): Who {
  const out = { ...who };
  for (const [id, figure] of Object.entries(who)) {
    const name = p.assets.find((a) => a.id === id)?.n;
    const j = frame.figs?.find((x) => x.n === id || x.n === name)?.j;
    if (!j) continue;
    out[id] = {
      ...figure,
      x: +((j[8]![0]! + j[11]![0]!) / 2).toFixed(2),
      z: +((j[8]![2]! + j[11]![2]!) / 2).toFixed(2),
      t: Math.round(((Math.atan2(j[2]![2]! - j[5]![2]!, j[5]![0]! - j[2]![0]!) * 180) / Math.PI + 360) % 360),
      j: ownJoints(j as unknown as Joints),
      ps: 'pic',
      ph: 1,
    };
  }
  return out;
}

export interface Spots {
  eye?: number | null;
  at: Record<string, { b: number[]; z?: number }>;
}

const SEAT = /\b(chair|stool)s?\b/i;
const TABLE = /\b(table|desk)s?\b/i;
const AT_TABLE = 1.3; // metres

/* a seat at a table looks at it, other furniture away from its wall */
function turnIn(box: RoomBoxGeo, asset: Asset, who: Who, assets: Asset[]): number | undefined {
  const { x, z } = who[asset.id]!;
  const tables = SEAT.test(asset.n) ? assets.filter((a) => TABLE.test(a.n) && who[a.id]).map((a) => [who[a.id]!.x - x, who[a.id]!.z - z] as const) : [];
  const [near] = tables.filter((d) => Math.hypot(...d) < AT_TABLE).sort((a, b) => Math.hypot(...a) - Math.hypot(...b));
  return near ? Math.round(((Math.atan2(near[0], near[1]) * 180) / Math.PI + 360) % 360) : fromWall(box, x, z);
}

/** Things stand exactly where the picture of this camera shows them. One without a height gets the height it has there. */
function standing(p: Project, { eye, at }: Spots, cam: Cam, format: unknown, props: { asset: Asset; tall?: number }[], box?: RoomBoxGeo): { project: Project; who: Who } {
  const [W, H] = formatSize(format);
  const who: Who = {};
  const tall = new Map<string, number>();
  for (const { asset, tall: known } of props) {
    const spot = asset.t === 'Prop' && at[asset.id];
    const stands = spot && standAt(cam, W, H, spot.b, { tall: known, far: spot.z && (eye ? (spot.z * lensOf(cam, W, H).eye[1]) / eye : spot.z) });
    if (!stands) continue;
    who[asset.id] = { ...stands, t: facing(cam, stands.x, stands.z) };
    if (!known) tall.set(asset.id, stands.h);
  }
  const assets = props.map((q) => q.asset);
  for (const asset of box ? assets.filter((a) => who[a.id]) : []) {
    const { x, z, t: ahead } = who[asset.id]!;
    const t = liesFlat(asset.n) ? 0 : (turnIn(box!, asset, who, assets) ?? ahead ?? 0); // its picture from above has the front of the room below
    who[asset.id] = { ...who[asset.id]!, t, was: [x, z, t] };
  }
  return { project: tall.size ? { ...p, assets: p.assets.map((a) => (tall.has(a.id) ? { ...a, tall: tall.get(a.id) } : a)) } : p, who };
}

/** From where a picture of a scenario was taken. */
export function cameraIn(state: State | undefined, img: string): Cam | undefined {
  const room = roomOf(state);
  const from = cameraOf(state?.views.find((v) => v.i === img)) as { cam?: Cam; i?: string } | undefined;
  return img === room?.i ? room.cam : from?.i === room?.i ? from?.cam : undefined;
}

/** The things that were found in a view of a scenario stand in it where the view shows them, and are taken out of its pictures when their sheets are there. A view from an unknown camera only says that they are there. */
export function propsInScenario(p: Project, asset: Id, state: Id, spots: Spots & { img: string }): Project {
  const found = p.assets.find((a) => a.id === asset)?.states.find((s) => s.id === state);
  const room = roomOf(found);
  const cam = cameraIn(found, spots.img);
  if (!cam) return Object.keys(spots.at).filter((id) => !found?.props?.[id]).reduce((q, id) => pinProp(q, asset, state, id), p);
  const { project, who } = standing(p, spots, cam, ASSET_FORMAT, p.assets.map(inFirstState), room?.geo.box);
  const pins: Who = found!.props ?? {};
  const fresh = Object.fromEntries(Object.entries(who).filter(([id]) => !pins[id]?.was)); // one that was found before stays where it is now
  const taken = { ...room!.taken };
  for (const [id, { b }] of Object.entries(spots.at)) taken[id] = { ...taken[id], [spots.img]: b };
  return editState(project, asset, state, { props: { ...pins, ...fresh }, room: { ...room!, taken } });
}

/** The props that nobody moved stand where the photo of the scenario shows them, as it was measured, and have the size that they have there. */
export function propsAsSeen(p: Project, asset: Id, state: Id, found: Record<Id, { x: number; y?: number; z: number; t: number; h: number; form: [wide: number, deep: number] }>): Project {
  const at = p.assets.find((a) => a.id === asset)?.states.find((s) => s.id === state);
  const room = withProps(p.assets, at);
  const props = { ...(at?.props as Who) };
  const tall = new Map<string, number>();
  for (const { asset: id, id: i, solid, was } of room?.props ?? []) {
    const [spot, now] = [found[id], props[id]!];
    if (!spot || !solid || !was || now.x !== was[0] || now.z !== was[1] || (now.t ?? 0) !== was[2]) continue;
    const [wide, deep] = spot.form;
    const [x, z] = pinOf(room!.cam, { wide, deep }, spot);
    props[id] = { ...now, x, ...(now.y ? { y: spot.y ?? now.y } : {}), z, t: spot.t, h: spot.h, was: [x, z, spot.t], form: { i, wide, deep } };
    tall.set(id, spot.h);
  }
  return editState({ ...p, assets: p.assets.map((a) => (tall.has(a.id) ? { ...a, tall: tall.get(a.id) } : a)) }, asset, state, { props });
}

/** A prop comes into a scenario, on a free spot of its floor. */
export function pinProp(p: Project, asset: Id, state: Id, prop: Id): Project {
  const at = p.assets.find((a) => a.id === asset)!.states.find((s) => s.id === state)!;
  const room = roomOf(at);
  const place = room ? { id: room.i, url: '', shapeUrl: '', cam: room.cam, geo: room.geo } : null;
  const height = heightOf(inFirstState(p.assets.find((a) => a.id === prop)!));
  return editState(p, asset, state, { props: putOn({ place, camera: room?.cam ?? START_CAMERA, who: at.props ?? {} }, prop, height) });
}

/** The things that were found in the picture of a frame, exactly where they are in it. cam: the camera of that picture. */
export function propsInPicture(p: Project, frame: number, cam?: Cam): Project {
  const f = stageFrame(p, frame);
  const seen = cam ?? (f?.at?.img === f?.img ? f?.at?.cam : undefined);
  if (!f?.stage?.n || !f.spots || f.spots.img !== f.img || !seen) return p;
  const { project, who } = standing(p, f.spots, seen, (p.film as { format?: string }).format, stageResolved(p, frame));
  const out = Object.fromEntries(Object.entries(f.stage.out ?? {}).filter(([id]) => !who[id]));
  return setFrame(project, frame, { stage: { ...f.stage, who: { ...f.stage.who, ...who }, out } });
}

function plainRoom(p: Project, frame: number): Project {
  const f = stageFrame(p, frame)!;
  const home = !f.stage?.n;
  const was = f.stage?.who ?? {};
  const cam = home ? (f.cam ?? START_CAMERA) : START_CAMERA;
  const next = setFrame(p, frame, { cam: { ...cam, ty: cam.ty ?? 0.95 } });
  const stage: StageData = { n: '', who: {}, sel: '', ...(home && f.stage?.mine ? { mine: 1 } : {}) };
  let who = dressed(everybody(next, frame, stage), was);
  if (home) who = asInPicture(next, f, who);
  return setFrame(next, frame, { stage: { ...stage, who } });
}

/** A frame without a real place is painted over its plain room, also when nobody has touched it. */
export function settle(p: Project, frame: number): Project {
  const f = stageFrame(p, frame);
  return !f?.stage || f.stage.n || f.stage.mine || f.geo ? p : setFrame(p, frame, figureFields(p, frame, f.stage.who));
}

export function arrange(p: Project, frame: number, plain = false): Project {
  const f = stageFrame(p, frame);
  if (!f) return p;
  const background = backgroundOf(stageResolved(p, frame));
  if (background && !plain) {
    const room = roomOf(background.state);
    if (!room) return p;
    if (f.stage?.n !== background.asset.id) {
      const stage: StageData = { n: background.asset.id, who: {}, sel: '' };
      const there = setFrame(p, frame, { stage, cam: { ...room.cam } });
      const dressedUp = setFrame(there, frame, { stage: { ...stage, who: dressed(everybody(there, frame, stage), f.stage?.who ?? {}) } });
      return propsInPicture(dressedUp, frame, room.cam);
    }
  } else if (!f.stage || f.stage.n) return plainRoom(p, frame);
  const stage = stageFrame(p, frame)!.stage!;
  const who = everybody(p, frame, stage);
  return who === stage.who ? p : setFrame(p, frame, flatIfMine(p, frame, { ...stage, who }));
}

const flatIfMine = (p: Project, frame: number, stage: StageData): Partial<StageFrame> =>
  stage.mine ? flat(stage, !!placeRoom(p, stageResolved(p, frame), stage)) : { stage };
