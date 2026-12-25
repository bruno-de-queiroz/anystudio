import { lensOf, ownJoints, type Joints } from '../lib/poses';
import { facing, flatFigures, putAll, standAt, type StageFigure, type Who } from '../lib/stage';
import { formatSize, type Project } from '../model';
import {
  backgroundOf, heightOf, placeRoom, roomOf, stageFrame, stageResolved, standersOf, START_CAMERA,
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
  const real = !!placeRoom(p, stageResolved(p, frame), f.stage?.n);
  return { ...flat({ ...f.stage!, ...more, who }, real), ...(f.img && { old: true }) };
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
    const real = !!placeRoom(p, stageResolved(p, f.id), f.stage.n);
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
  const room = placeRoom(p, cast, stage.n);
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

/** The things that were found in the picture of a frame, exactly where they are in it. cam: the camera of that picture. */
export function propsInPicture(p: Project, frame: number, cam?: Cam): Project {
  const f = stageFrame(p, frame);
  const seen = cam ?? (f?.at?.img === f?.img ? f?.at?.cam : undefined);
  if (!f?.stage?.n || !f.spots || f.spots.img !== f.img || !seen) return p;
  const { eye, at } = f.spots;
  const [W, H] = formatSize((p.film as { format?: string }).format);
  const who = { ...f.stage.who };
  const out = { ...f.stage.out };
  const tall = new Map<string, number>();
  for (const { asset, tall: known } of stageResolved(p, frame)) {
    const spot = asset.t === 'Prop' && at[asset.id];
    const stands = spot && standAt(seen, W, H, spot.b, { tall: known, far: spot.z && (eye ? (spot.z * lensOf(seen, W, H).eye[1]) / eye : spot.z) });
    if (!stands) continue;
    who[asset.id] = { ...stands, t: facing(seen, stands.x, stands.z) };
    delete out[asset.id];
    if (!known) tall.set(asset.id, stands.h);
  }
  const sized = { ...p, assets: p.assets.map((a) => (tall.has(a.id) ? { ...a, tall: tall.get(a.id) } : a)) };
  return setFrame(sized, frame, { stage: { ...f.stage, who, out } });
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
  stage.mine ? flat(stage, !!placeRoom(p, stageResolved(p, frame), stage.n)) : { stage };
