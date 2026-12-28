import { lensOf, tallOf, type Joints } from '../lib/poses';
import { boxSeen, homeCam, pinned, stateAt, type PlacedView, type PlainGeo, type PlaceGeo, type ScenePlace, type Stander, type StageFigure, type StageScene, type Who } from '../lib/stage';
import { formatSize, type Asset, type Frame, type Project, type Resolved, type State } from '../model';
import { resolvedAt } from '../state';

export type Cam = StageScene['camera'];

export interface Room {
  i: string;
  cam: Cam;
  geo: PlaceGeo;
  shape?: string;
  things?: number[][]; // where they are in the picture, 0..1
  sharp?: string; // the picture again, larger, with its things painted close up
  pano?: string; // the whole room as a panorama, painted when another camera needs it
  r?: number; // its seed
  flat?: true | 'loop'; // the panorama of a room with corners: its box, or its loop of walls, cut open and laid flat. The one of a round place goes all the way around
  laid?: string[]; // the pictures of the views that are painted into it
  depths?: Record<string, Pick<PlacedView, 'cam' | 'walls'> & { shape: string }>; // what was measured of each of them
  taken?: Record<string, Record<string, number[]>>; // the props that were made of things in it, and where which picture shows them, 0..1
  cleared?: Record<string, { i: string; of: string[] }>; // its photo and its views without them
  without?: string[]; // the ones that are not in the panorama
  props?: ReturnType<typeof pinned>; // see placeRoom: they are kept in the state
}

/* the mannequin of a character, made from the sheet it was given with */
export interface Body {
  i: string; // the sheet
  file: string;
  j: Joints;
}

export interface StageData {
  who: Who;
  out?: Record<string, number>;
  sel?: string;
  n?: string;
  mine?: number;
  follow?: number; // it goes on from a clip: its people come from its picture
  plate?: { k: string; i: string; r?: number };
}

export type StageFrame = Frame & {
  img?: string;
  seen?: string;
  cam?: Cam;
  old?: boolean;
  made?: Record<string, string>;
  stage?: StageData;
  geo?: PlainGeo;
  figs?: { n: string; k?: number; j: number[][] }[];
  at?: { img: string; cam: Cam };
  spots?: { img: string; eye?: number | null; at: Record<string, { b: number[]; z?: number }> }; // the things of its picture, see propsInPicture
  shots?: Record<string, Pick<StageFrame, 'cam' | 'stage' | 'figs' | 'geo'>>; // the scenes of its other pictures
};

export const START_CAMERA: Cam = { yaw: 30, pitch: 12, dist: 5.2, lens: 35 };

export const stageFrame = (p: Project, id: number) => p.frames.find((f) => f.id === id) as StageFrame | undefined;
export const stageResolved = (p: Project, frame: number): Resolved[] => resolvedAt(p, { level: 'frame', id: frame });

export const backgroundOf = (cast: Resolved[]) => cast.find((r) => r.asset.t === 'Background' && r.views[0]?.i);

export function roomOf(state: { views: { i: string }[]; room?: unknown } | undefined): Room | undefined {
  const room = state?.room as Room | undefined;
  if (!room?.shape || !room.geo || room.i !== state!.views[0]?.i) return undefined;
  const { pano, laid: _laid, flat, ...unpainted } = room;
  const { ball, loop } = room.geo.box ?? {};
  return pano && flat !== (ball ? undefined : loop?.length ? 'loop' : true) ? unpainted : room; // painted for another shape
}

export function sizeOfRoom({ cam, geo }: Room): string {
  const camera = `The camera is ${lensOf(cam, 16, 9).eye[1].toFixed(2)} m above the floor.`;
  if (geo.box?.ball) return `${camera} What is all around is ${(geo.box.ball.r / 100).toFixed(1)} m away.`;
  if (!geo.box || geo.box.open) return camera;
  const [wide, deep] = [geo.box.x, geo.box.z].map(([from, to]) => ((to - from) / 100).toFixed(1));
  return `${camera} The room is about ${wide} by ${deep} m, and ${(geo.box.h / 100).toFixed(1)} m high.`;
}

export function bodyOf(state: { views: { i: string }[]; body?: unknown } | undefined): Body | undefined {
  const body = state?.body as Body | undefined;
  return body?.i && body.i === state!.views[0]?.i ? body : undefined;
}

const fitted = new WeakMap<Who, { with: string; who: Who }>();

/* the same object for the same people, or the view would think that somebody moved them */
function withBodies(who: Who, cast: Resolved[]): Who {
  const bodies = cast.flatMap((r) => bodyOf(r.state) ?? []);
  const key = bodies.map((b) => b.file).join();
  const known = fitted.get(who);
  if (known?.with === key) return known.who;
  const own = Object.fromEntries(Object.entries(who).map(([name, p]) => [name, { ...p, b: bodyOf(cast.find((r) => r.asset.id === name)?.state)?.j }]));
  fitted.set(who, { with: key, who: own });
  return own;
}

const NOBODY: Who = {};

/** The place of a state with the props that are pinned in it. */
export function withProps(assets: Asset[], state: State | undefined): Room | undefined {
  const room = roomOf(state);
  const props = room && pinned(assets, state);
  return props?.length ? { ...room!, props } : room;
}

/** The state of the scenario that a frame is in. */
export const placeState = (p: Project, cast: Resolved[], n: string | undefined): State | undefined =>
  n ? (cast.find((r) => r.asset.id === n)?.state ?? p.assets.find((a) => a.id === n)?.states[0]) : undefined;

/** The props that stand in a scenario in a frame: what was moved there stands where it was put, what was taken out is gone, and what was added is there too. */
export function pinsIn(scenario: State | undefined, stage: StageData | undefined): Who {
  const pins = (scenario?.props ?? {}) as Who;
  const there = Object.entries(pins).flatMap(([id, pin]) => {
    if (stage?.out?.[id]) return [];
    const own = stage?.who[id];
    return [[id, { ...pin, ...(own?.pin && { x: own.x, y: own.y, z: own.z, t: own.t, ...(own.s && { s: own.s }) }), pin: 1 as const }] as const];
  });
  const added = Object.entries(stage?.who ?? {}).filter(([id, figure]) => scenario && figure.pin && !pins[id]);
  return Object.fromEntries([...there, ...added]);
}

export function placeRoom(p: Project, cast: Resolved[], stage: StageData | undefined): Room | undefined {
  const scenario = placeState(p, cast, stage?.n);
  return withProps(p.assets, scenario && { ...scenario, props: pinsIn(scenario, stage) });
}

export const inFirstState = (asset: Asset): Resolved => inState(asset, asset.states[0]!);

function inState(asset: Asset, state: State): Resolved {
  return { asset, state, how: '', views: state.views, look: state.look ?? asset.look ?? '', wear: state.wear ?? '', tall: state.tall ?? asset.tall };
}

export const heightOf = (r: Resolved): number => tallOf({ tall: r.tall, t: r.asset.t, look: r.look, wear: r.wear });

const PROP_SIDES = { side: 'From the side', back: 'From the back', above: 'From above' } as const;

export function standersOf(cast: Resolved[], real: boolean, src: (file: string) => string): Stander[] {
  return cast
    .filter((r) => r.views[0]?.i && (r.asset.t === 'Character' || (r.asset.t === 'Prop' && real)))
    .map((r) => {
      const main = r.views[0]!;
      const stander: Stander = { name: r.asset.id, label: r.asset.n, kind: r.asset.t as Stander['kind'], picture: src(main.i) };
      const body = bodyOf(r.state);
      if (body) stander.body = src(body.file);
      if (r.asset.t === 'Prop') {
        stander.sheet = !!(main.made as Record<string, unknown> | undefined)?.sheet;
        const views: NonNullable<Stander['views']> = {};
        for (const [side, name] of Object.entries(PROP_SIDES)) {
          const found = r.views.find((v) => v.n === name);
          if (found) views[side as keyof typeof PROP_SIDES] = src(found.i);
        }
        stander.views = views;
      }
      return stander;
    });
}

/** The props of a scenario, and where they stand in it. Their height is the one of the prop itself. */
export function propsOf(assets: Asset[], state: State | undefined): { cast: Resolved[]; who: Who } {
  const pins: Who = state?.props ?? {};
  const cast = assets.filter((a) => a.t === 'Prop' && pins[a.id]).map((a) => inState(a, stateAt(a, pins[a.id]!)));
  return { cast, who: Object.fromEntries(cast.map((r) => [r.asset.id, { ...pins[r.asset.id]!, h: heightOf(r) }])) };
}

const SPOT = ['x', 'y', 'z', 't'] as const;

export const sameSpot = (a: Partial<StageFigure>, b: Partial<StageFigure> | undefined): boolean => SPOT.every((k) => (a[k] ?? 0) === (b?.[k] ?? 0));

/** What a view does with the props of its scenario until it is saved: where one was put, or null for one that was taken out. */
export type Moves = Record<string, StageFigure | null>;

export const withMoves = (pins: unknown, moves: Moves | undefined): Who =>
  Object.fromEntries(Object.entries({ ...(pins as Who), ...moves }).flatMap(([id, figure]) => (figure ? [[id, figure]] : [])));

export function movesFrom(pins: unknown, who: Who): Moves | undefined {
  const all = (pins ?? {}) as Who;
  const moved = Object.keys(all).filter((id) => !who[id] || !sameSpot(who[id], all[id]));
  return moved.length ? Object.fromEntries(moved.map((id) => [id, who[id] ?? null])) : undefined;
}

export interface SceneParts {
  camera: Cam | undefined;
  format: unknown;
  cast: Resolved[];
  room: Room | undefined;
  who: Who | undefined;
  geo: PlainGeo | undefined;
  walls: boolean;
  src: (file: string) => string;
}

function placeOf(room: Room, src: (file: string) => string): ScenePlace {
  const { cam, geo, sharp, pano, props, cleared, without = [] } = room;
  const empty = cleared?.[room.i];
  const apart = [...new Set([...(empty?.of ?? []), ...without])];
  const views = (room.laid ?? []).flatMap((i) => {
    const seen = room.depths?.[i];
    return seen && !homeCam(seen.cam, cam) ? [{ cam: seen.cam, walls: seen.walls, url: src(cleared?.[i]?.i ?? i), shapeUrl: src(seen.shape) }] : [];
  });
  return {
    id: room.i,
    url: src(empty?.i ?? sharp ?? room.i),
    shapeUrl: src((empty && room.depths?.[room.i]?.shape) ?? room.shape!),
    cam,
    geo: views.length && geo.box ? { ...geo, box: boxSeen(geo.box, cam, views) } : geo,
    ...(sharp && { sharp }),
    ...(pano && { pano, panoUrl: src(pano) }),
    ...(views.length && { views, guess: geo.box }),
    ...(apart.length && { apart }),
    ...(props && { props: props.map(({ solid, ...prop }) => ({ ...prop, url: src(prop.id), ...(solid && { solid: { ...solid, shape: src(solid.shape), look: src(solid.look) } }) })) }),
  };
}

export function sceneOf({ camera, format, cast, room, who, geo, walls, src }: SceneParts): StageScene {
  const [width, height] = formatSize(format);
  return {
    place: room ? placeOf(room, src) : null,
    camera: camera ?? START_CAMERA,
    format: { width, height },
    cast: standersOf(cast, !!room, src),
    who: withBodies(who ?? NOBODY, cast),
    geo: room ? undefined : geo,
    standardSet: !room && walls,
  };
}

export const wallsOf = (frame: StageFrame | undefined, cast: Resolved[]): boolean =>
  !!(frame?.geo || frame?.stage?.mine || (backgroundOf(cast)?.asset as { d3?: unknown } | undefined)?.d3);

export function sceneOfFrame(p: Project, frame: number, src: (file: string) => string): StageScene {
  const f = stageFrame(p, frame);
  const cast = stageResolved(p, frame);
  const room = placeRoom(p, cast, f?.stage);
  return sceneOf({
    camera: f?.cam,
    format: (p.film as { format?: string }).format,
    cast: cast.filter((r) => !room?.props?.some((prop) => prop.asset === r.asset.id)), // they are in the place already
    room,
    who: f?.stage?.who,
    geo: f?.geo,
    walls: wallsOf(f, cast),
    src,
  });
}
