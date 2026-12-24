/* Changes of the stage of frames, as pure functions of the film. Nothing here asks a model */
import { ownJoints, type Joints } from '../lib/poses';
import { flatFigures, putAll, type StageFigure, type Who } from '../lib/stage';
import type { Project } from '../model';
import {
  backgroundOf, heightOf, placeRoom, roomOf, stageFrame, stageResolved, standersOf, START_CAMERA,
  type StageData, type StageFrame,
} from './scene';

/** The same project with fields of one frame changed. */
export function setFrame(p: Project, id: number, fields: Partial<StageFrame>): Project {
  return { ...p, frames: p.frames.map((f) => (f.id === id ? { ...f, ...fields } : f)) };
}

/** In a plain room, what is set in the view is what the blocks for the picture model show. */
function flat(stage: StageData, real: boolean): Partial<StageFrame> {
  return real ? { stage } : { stage: { ...stage, mine: 1 }, figs: flatFigures(stage.who) };
}

/** The fields after the figures changed; the picture no longer fits. */
export function figureFields(p: Project, frame: number, who: Who, more: Partial<StageData> = {}): Partial<StageFrame> {
  const f = stageFrame(p, frame)!;
  const real = !!placeRoom(p, stageResolved(p, frame), f.stage?.n);
  return { ...flat({ ...f.stage!, ...more, who }, real), ...(f.img && { old: true }) };
}

/** A height belongs to the asset, so it is the same in every frame. The same project when all fit. */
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

/** A figure takes over the pose it had before. */
function wearPose(figure: StageFigure, was: StageFigure | undefined): StageFigure {
  if (!was) return figure;
  const kept = Object.fromEntries(POSE_KEYS.filter((k) => was[k] != null).map((k) => [k, was[k]]));
  return { ...figure, ...kept };
}

/** Puts in every character who is not there and was not taken out. */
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

/** The figures that were read from the frame's own picture stand as they are in it. */
function asInPicture(p: Project, frame: StageFrame, who: Who): Who {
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

/** No background: a plain room, or the one read from the frame's picture. */
function plainRoom(p: Project, frame: number): Project {
  const f = stageFrame(p, frame)!;
  const home = !f.stage?.n;
  const was = f.stage?.who ?? {};
  const cam = home ? (f.cam ?? START_CAMERA) : START_CAMERA;
  const next = setFrame(p, frame, { cam: { ...cam, ty: cam.ty ?? 0.95 } });
  const stage: StageData = { n: '', who: {}, sel: '', ...(home && f.stage?.mine ? { mine: 1 } : {}) };
  let who = everybody(next, frame, stage);
  for (const id of Object.keys(who)) who = { ...who, [id]: wearPose(who[id]!, was[id]) };
  if (home) who = asInPicture(next, f, who);
  return setFrame(next, frame, { stage: { ...stage, who } });
}

/** The first figures of a new place. */
export function begin(p: Project, frame: number): Project {
  const stage = stageFrame(p, frame)?.stage;
  if (!stage?.first) return p;
  const { first: _first, was = {}, ...rest } = stage;
  const who = everybody(p, frame, rest);
  const dressed: Who = {};
  for (const [id, figure] of Object.entries(who))
    dressed[id] = stage.who[id] ? { ...figure, hand: 1 } : wearPose(figure, was[id]);
  return setFrame(p, frame, { stage: { ...rest, who: dressed } });
}

/**
 * Brings the stage of a frame up to what the frame links to: its place, and somebody new in it.
 * `plain`: the shape of the background cannot be read. The same project when nothing is to do.
 */
export function arrange(p: Project, frame: number, plain = false): Project {
  const f = stageFrame(p, frame);
  if (!f) return p;
  const background = backgroundOf(stageResolved(p, frame));
  if (background && !plain) {
    const room = roomOf(background.state);
    if (!room) return p;
    if (f.stage?.n !== background.asset.id) {
      const stage: StageData = { n: background.asset.id, who: {}, sel: '', first: 1, was: f.stage?.who ?? {} };
      return setFrame(p, frame, { stage, cam: { ...room.cam } });
    }
  } else if (!f.stage || f.stage.n) return plainRoom(p, frame);
  const stage = stageFrame(p, frame)!.stage!;
  if (stage.first) return p;
  const who = everybody(p, frame, stage);
  return who === stage.who ? p : setFrame(p, frame, flatIfMine(p, frame, { ...stage, who }));
}

const flatIfMine = (p: Project, frame: number, stage: StageData): Partial<StageFrame> =>
  stage.mine ? flat(stage, !!placeRoom(p, stageResolved(p, frame), stage.n)) : { stage };
