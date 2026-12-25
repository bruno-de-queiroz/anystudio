import { JOINT, jointsOf, lensOf, placeFigure, type Vec3 } from '../lib/poses';
import type { PlaceGeo } from '../lib/stage';
import { formatSize, type Project } from '../model';
import type { ReadScene } from '../state';
import { placeRoom, stageFrame, stageResolved, START_CAMERA, type Cam, type StageFrame } from './scene';
import { asInPicture, setFrame } from './edits';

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

/** Everybody of the picture in the real place. How far somebody is comes from where the feet are in the picture: the body model takes a child for a far adult. */
function inRoom(p: Project, f: StageFrame, figs: NonNullable<StageFrame['figs']>, seen: Cam): StageFrame['stage'] {
  const [W, H] = formatSize((p.film as { format?: string }).format);
  const camera = f.at?.cam ?? f.cam ?? START_CAMERA;
  const from = lensOf(seen, W, H);
  const to = lensOf(camera, W, H);
  const angle = ((camera.yaw - seen.yaw) * Math.PI) / 180;
  const [s, c] = [Math.sin(angle), Math.cos(angle)];
  const turnedFigs = figs.map(({ n, j }) => ({ n, j: j.map(([x, y, z]) => [x! * c + z! * s, y!, z! * c - x! * s]) }));
  const who = asInPicture(p, { ...f, figs: turnedFigs }, f.stage!.who);
  for (const { n, j } of figs) {
    const figure = who[n];
    if (!figure) continue;
    const J = jointsOf(figure);
    const feet = middle(...(FEET.map((k) => placeFigure({ ...figure, x: 0, z: 0 })(J[k]!)) as [Vec3, Vec3]));
    const [x, y] = from.toScreen(middle(...(FEET.map((k) => j[k]) as [Vec3, Vec3])));
    const spot = to.toFloor(x, y, feet[1]);
    const was = f.stage!.who[n]!;
    who[n] = { ...figure, x: +(spot ? spot[0] - feet[0] : was.x).toFixed(2), z: +(spot ? spot[1] - feet[2] : was.z).toFixed(2) };
  }
  const { follow: _follow, ...stage } = f.stage!;
  return { ...stage, who };
}

export function applyScene(project: Project, frame: number, scene: ReadScene): Project {
  const f = stageFrame(project, frame);
  if (!f || !scene.cam?.lens) return project;
  const seen = f.img;
  const people = scene.items.filter((x) => x.fig);
  const idOf = (name: string) => project.assets.find((a) => a.n === name)?.id ?? name;
  const figs = people.map((x) => ({ n: idOf(x.n), j: x.fig as number[][] }));
  if (placeRoom(project, stageResolved(project, frame), f.stage?.n)) {
    const follows = f.stage?.follow && scene.cam.yaw != null;
    return setFrame(project, frame, { seen, ...(follows && { stage: inRoom(project, f, figs, { ...START_CAMERA, ...scene.cam } as Cam) }) });
  }
  const had = f.cam ?? START_CAMERA;
  let cam = scene.cam.yaw == null ? { ...had, lens: scene.cam.lens } : ({ ...had, ...scene.cam } as typeof had);
  let geo = scene.geo as PlaceGeo | undefined;
  if (!people.length && geo) {
    cam = { ...cam, yaw: had.yaw };
    geo = turned(geo, had.yaw);
  }
  const made = { ...f.made };
  if (!f.old && seen) delete made[seen];
  const fields: Partial<StageFrame> = { seen, figs, cam, stage: undefined, ...(f.made && { made }) };
  if (geo) fields.geo = geo;
  if (seen) fields.at = { img: seen, cam: { ...cam } };
  return setFrame(project, frame, fields);
}
