/* The small picture of a frame's camera, where there is no picture yet */
import { drawRoom, drawStage, type Resources } from '../lib/stage';
import type { Project } from '../model';
import { sceneOfFrame, stageFrame, stageResolved, wallsOf } from './scene';

/** A real place with its figures, or the plain room with its blocks. Draws what has arrived. */
export function drawThumbnail(canvas: HTMLCanvasElement, p: Project, frame: number, res: Resources, src: (file: string) => string): void {
  const f = stageFrame(p, frame);
  if (!f) return;
  const scene = sceneOfFrame(p, frame, src);
  canvas.height = Math.round((canvas.width * scene.format.height) / scene.format.width);
  if (scene.place) drawStage(canvas, scene, res);
  else drawRoom(canvas, scene.camera, wallsOf(f, stageResolved(p, frame)), f.geo ?? null, f.figs ?? []);
}
