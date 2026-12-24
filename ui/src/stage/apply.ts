/* Takes the scene that was read from a frame's picture into the frame, as applyScene in engine.js */
import type { PlaceGeo } from '../lib/stage';
import type { Project } from '../model';
import type { ReadScene } from '../state';
import { placeRoom, stageFrame, stageResolved, START_CAMERA, type StageFrame } from './scene';
import { setFrame } from './edits';

/* nobody to say which way is front, so the camera keeps its side and the room is turned to it */
function turned(geo: PlaceGeo & { box?: { a?: number } }, degrees: number): PlaceGeo {
  const s = Math.sin((degrees * Math.PI) / 180);
  const c = Math.cos((degrees * Math.PI) / 180);
  return {
    ...geo,
    ...(geo.box ? { box: { ...geo.box, a: (geo.box.a ?? 0) + degrees } } : {}),
    p: geo.p.map((p) => p && [Math.round(p[0]! * c + p[2]! * s), p[1]!, Math.round(p[2]! * c - p[0]! * s)]),
  };
}

export function applyScene(project: Project, frame: number, scene: ReadScene): Project {
  const f = stageFrame(project, frame);
  if (!f || !scene.cam?.lens) return project;
  const seen = f.img;
  // a frame in a real place keeps its own camera and poses
  if (placeRoom(project, stageResolved(project, frame), f.stage?.n)) return setFrame(project, frame, { seen });
  const people = scene.items.filter((x) => x.fig);
  const idOf = (name: string) => project.assets.find((a) => a.n === name)?.id ?? name;
  const figs = people.map((x) => ({ n: idOf(x.n), j: x.fig as number[][] }));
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
