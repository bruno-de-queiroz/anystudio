/* The film as the stage sees it: which place a frame stands in, who can stand there, and the scene to draw */
import { tallOf } from '../lib/poses';
import type { PlainGeo, PlaceGeo, Stander, StageFigure, StageScene, Who } from '../lib/stage';
import { formatSize, type Frame, type Project, type Resolved } from '../model';
import { resolvedAt } from '../state';

export type Cam = StageScene['camera'];

/** The 3D shape read from the picture `i` of a background, kept on its state. */
export interface Room {
  i: string;
  cam: Cam;
  geo: PlaceGeo;
  shape?: string;
}

export interface StageData {
  who: Who;
  out?: Record<string, number>;
  sel?: string;
  /** The background asset. Empty: a plain room. */
  n?: string;
  /** A plain room that was set here: the pictures are painted over its figures. */
  mine?: number;
  /** Nobody was put in yet; `was` keeps the poses of the place before. */
  first?: number;
  was?: Who;
  plate?: { k: number; i: string; r?: number };
  spots?: { k: string; w: Record<string, string> };
}

/** The fields of a frame that the stage reads and writes. */
export type StageFrame = Frame & {
  img?: string;
  seen?: string;
  ask?: string;
  cam?: Cam;
  old?: boolean;
  made?: Record<string, string>;
  stage?: StageData;
  geo?: PlainGeo;
  figs?: { n: string; k?: number; j: number[][] }[];
  at?: { img: string; cam: Cam };
};

/** Where a camera starts in a room that has none. */
export const START_CAMERA: Cam = { yaw: 30, pitch: 12, dist: 5.2, lens: 35 };

export const stageFrame = (p: Project, id: number) => p.frames.find((f) => f.id === id) as StageFrame | undefined;
export const stageResolved = (p: Project, frame: number): Resolved[] => resolvedAt(p, { level: 'frame', id: frame });

/** The background the frame links to. */
export const backgroundOf = (cast: Resolved[]) => cast.find((r) => r.asset.t === 'Background' && r.views[0]?.i);

/** The shape of a background, when it fits the main picture it has now. */
export function roomOf(state: { views: { i: string }[]; room?: unknown } | undefined): Room | undefined {
  const room = state?.room as Room | undefined;
  return room?.shape && room.geo && room.i === state!.views[0]?.i ? room : undefined;
}

/** The shape of the place the frame's stage is in; none: a plain room. */
export function placeRoom(p: Project, cast: Resolved[], n: string | undefined): Room | undefined {
  if (!n) return undefined;
  const linked = cast.find((r) => r.asset.id === n);
  return roomOf(linked?.state ?? p.assets.find((a) => a.id === n)?.states[0]);
}

export const heightOf = (r: Resolved): number => tallOf({ tall: r.tall, t: r.asset.t, look: r.look, wear: r.wear });

const PROP_SIDES = { side: 'From the side', back: 'From the back', above: 'From above' } as const;

/** Who can stand in the place: characters, and in a real place also props. */
export function standersOf(cast: Resolved[], real: boolean, src: (file: string) => string): Stander[] {
  return cast
    .filter((r) => r.views[0]?.i && (r.asset.t === 'Character' || (r.asset.t === 'Prop' && real)))
    .map((r) => {
      const main = r.views[0]!;
      const stander: Stander = { name: r.asset.id, label: r.asset.n, kind: r.asset.t as Stander['kind'], picture: src(main.i) };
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

export interface SceneParts {
  camera: Cam | undefined;
  format: unknown;
  cast: Resolved[];
  room: Room | undefined;
  who: Who | undefined;
  geo: PlainGeo | undefined;
  /** The plain room has walls: it was set here, or the background asks for them. */
  walls: boolean;
  src: (file: string) => string;
}

export function sceneOf({ camera, format, cast, room, who, geo, walls, src }: SceneParts): StageScene {
  const [width, height] = formatSize(format);
  return {
    place: room ? { id: room.i, url: src(room.i), shapeUrl: src(room.shape!), cam: room.cam, geo: room.geo } : null,
    camera: camera ?? START_CAMERA,
    format: { width, height },
    cast: standersOf(cast, !!room, src),
    who: who ?? {},
    geo: room ? undefined : geo,
    standardSet: !room && walls,
  };
}

export const wallsOf = (frame: StageFrame | undefined, cast: Resolved[]): boolean =>
  !!(frame?.geo || frame?.stage?.mine || (backgroundOf(cast)?.asset as { d3?: unknown } | undefined)?.d3);

/** The whole scene of a frame, for whoever is not drawing it in React. */
export function sceneOfFrame(p: Project, frame: number, src: (file: string) => string): StageScene {
  const f = stageFrame(p, frame);
  const cast = stageResolved(p, frame);
  return sceneOf({
    camera: f?.cam,
    format: (p.film as { format?: string }).format,
    cast,
    room: placeRoom(p, cast, f?.stage?.n),
    who: f?.stage?.who,
    geo: f?.geo,
    walls: wallsOf(f, cast),
    src,
  });
}

export const figureCm = (p: StageFigure) => Math.round(p.h * 100);
