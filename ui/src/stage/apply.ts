import { JOINT, jointsOf, lensOf, placeFigure, type Vec3 } from '../lib/poses';
import type { PlaceGeo, Who } from '../lib/stage';
import { formatSize, type Project } from '../model';
import type { ReadScene } from '../state';
import { backgroundOf, heightOf, roomOf, stageFrame, stageResolved, START_CAMERA, type Cam, type StageData, type StageFrame } from './scene';
import { asInPicture, propsInPicture, setFrame } from './edits';

function turned(geo: PlaceGeo & { box?: { a?: number } }, degrees: number): PlaceGeo {
  const s = Math.sin((degrees * Math.PI) / 180);
  const c = Math.cos((degrees * Math.PI) / 180);
  return {
    ...geo,
    ...(geo.box ? { box: { ...geo.box, a: (geo.box.a ?? 0) + degrees } } : {}),
    p: geo.p.map((p) => p && [Math.round(p[0]! * c + p[2]! * s), p[1]!, Math.round(p[2]! * c - p[0]! * s)]),
  };
}

const FEET = [JOINT.rightAnkle, JOINT.leftAnkle];
const middle = (a: Vec3, b: Vec3) => a.map((v, i) => (v + b[i]!) / 2) as Vec3;

/** The camera of a picture that was made in this place. */
export const cameraKnown = (p: Project, img: string, place: string): Cam | undefined =>
  (p.frames as StageFrame[]).find((f) => f.at?.img === img && f.stage?.n === place)?.at!.cam;

export function swapScene(p: Project, frame: number, before: StageFrame): Project {
  const f = stageFrame(p, frame);
  if (!f?.img || f.img === before.img) return p;
  const shots = { ...f.shots };
  if (before.img && (before.seen === before.img || before.at?.img === before.img)) {
    const { cam, stage, figs, geo } = before;
    shots[before.img] = { cam: before.at?.img === before.img ? before.at.cam : cam, stage, figs, geo };
  }
  const mine = shots[f.img];
  return setFrame(p, frame, { shots, ...(mine && { ...mine, seen: f.img, ...(mine.cam && { at: { img: f.img, cam: { ...mine.cam } } }) }) });
}

/** Everybody of the picture in the real place. How far somebody is comes from where the feet are in the picture: the body model takes a child for a far adult. */
function inRoom(p: Project, f: StageFrame, place: string, figs: NonNullable<StageFrame['figs']>, seen: Cam, camera: Cam): StageData {
  const [W, H] = formatSize((p.film as { format?: string }).format);
  const from = lensOf(seen, W, H);
  const to = lensOf(camera, W, H);
  const angle = ((camera.yaw - seen.yaw) * Math.PI) / 180;
  const [s, c] = [Math.sin(angle), Math.cos(angle)];
  const turnedFigs = figs.map(({ n, j }) => ({ n, j: j.map(([x, y, z]) => [x! * c + z! * s, y!, z! * c - x! * s]) }));
  const { follow: _follow, ...stage } = f.stage ?? { who: {} };
  const had: Who = {};
  for (const [id, { hand: _hand, ...figure }] of Object.entries(stage.who)) had[id] = figure;
  for (const r of stageResolved(p, f.id))
    if (r.asset.t === 'Character' && !had[r.asset.id] && figs.some((x) => x.n === r.asset.id)) had[r.asset.id] = { x: 0, z: 0, y: 0, t: 0, h: heightOf(r) };
  const who = asInPicture(p, { ...f, figs: turnedFigs }, had);
  for (const { n, j } of figs) {
    const figure = who[n];
    if (!figure) continue;
    const J = jointsOf(figure);
    const feet = middle(...(FEET.map((k) => placeFigure({ ...figure, x: 0, z: 0 })(J[k]!)) as [Vec3, Vec3]));
    const [x, y] = from.toScreen(middle(...(FEET.map((k) => j[k]) as [Vec3, Vec3])));
    const spot = to.toFloor(x, y, feet[1]);
    const was = had[n]!;
    who[n] = { ...figure, x: +(spot ? spot[0] - feet[0] : was.x).toFixed(2), z: +(spot ? spot[1] - feet[2] : was.z).toFixed(2) };
  }
  const out = Object.fromEntries(Object.entries(stage.out ?? {}).filter(([id]) => !who[id]));
  return { ...stage, n: place, out, sel: '', who };
}

export function applyScene(project: Project, frame: number, scene: ReadScene): Project {
  const f = stageFrame(project, frame);
  if (!f || !scene.cam?.lens) return project;
  const seen = f.img;
  const people = scene.items.filter((x) => x.fig);
  const idOf = (name: string) => project.assets.find((a) => a.n === name)?.id ?? name;
  const figs = people.map((x) => ({ n: idOf(x.n), j: x.fig as number[][] }));
  const made = { ...f.made };
  if (!f.old && seen) delete made[seen];
  const background = backgroundOf(stageResolved(project, frame));
  if (seen && background && roomOf(background.state)) {
    const place = background.asset.id;
    const cam = (scene.room?.cam as Cam | null | undefined) ?? cameraKnown(project, seen, place) ?? (f.stage?.follow ? f.cam : undefined);
    if (!cam || scene.cam.yaw == null) return setFrame(project, frame, { seen });
    const stage = inRoom(project, f, place, figs, { ...START_CAMERA, ...scene.cam } as Cam, cam);
    return propsInPicture(setFrame(project, frame, { seen, stage, cam: { ...cam }, at: { img: seen, cam: { ...cam } }, ...(f.made && { made }) }), frame);
  }
  const had = f.cam ?? START_CAMERA;
  let cam = scene.cam.yaw == null ? { ...had, lens: scene.cam.lens } : ({ ...had, ...scene.cam } as typeof had);
  let geo = scene.geo as PlaceGeo | undefined;
  if (!people.length && geo) {
    cam = { ...cam, yaw: had.yaw };
    geo = turned(geo, had.yaw);
  }
  const fields: Partial<StageFrame> = { seen, figs, cam, stage: undefined, ...(f.made && { made }) };
  if (geo) fields.geo = geo;
  if (seen) fields.at = { img: seen, cam: { ...cam } };
  return setFrame(project, frame, fields);
}
