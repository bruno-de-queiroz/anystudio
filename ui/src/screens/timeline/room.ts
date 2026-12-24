import type { Camera } from '../../lib/poses';
import type { Project } from '../../model';
import { resolvedAt } from '../../state';
import type { FrameData } from '../frame/data';

export interface RoomFigure {
  j: number[][];
  k?: number;
}

const PLAIN: RoomFigure = {
  j: [
    [0.02, 1.37, 0.27], [0.02, 1.17, 0.12], [-0.22, 1.05, 0.1], [-0.27, 0.62, 0.2], [-0.2, 0.1, 0.32], [0.22, 1.05, 0.1], [0.52, 0.97, 0.05],
    [0.41, 1.3, 0.24], [-0.12, 0.48, -0.1], [-0.33, 0.12, 0.22], [-0.3, 0.1, -0.35], [0.12, 0.48, -0.1], [0.4, 0.6, 0.36], [0.4, 0.1, 0.3],
  ],
};
const NEW_CAM: Camera = { yaw: 30, pitch: 12, dist: 5.2, lens: 35 };

function figuresOf(p: Project, frame: FrameData): RoomFigure[] {
  const people = resolvedAt(p, { level: 'frame', id: frame.id }).filter((r) => r.asset.t === 'Character');
  const figures = ((frame.figs as (RoomFigure & { n: string })[] | undefined) ?? []).filter(
    (x) => people.some((r) => r.asset.id === x.n) || !p.assets.some((a) => a.id === x.n),
  );
  if (figures.length) return figures.map(({ j, k }) => ({ j, k }));
  return people.length ? [PLAIN] : [];
}

export function roomOf(p: Project, id: number): string {
  const frame = p.frames.find((f) => f.id === id) as FrameData | undefined;
  if (!frame) return JSON.stringify({ cam: NEW_CAM, set: false, geo: null, figures: [] });
  const background = resolvedAt(p, { level: 'frame', id }).find((r) => r.asset.t === 'Background')?.asset as { d3?: unknown } | undefined;
  const set = !!(frame.geo || background?.d3 || frame.stage?.mine);
  return JSON.stringify({ cam: frame.cam ?? NEW_CAM, set, geo: frame.geo ?? null, figures: figuresOf(p, frame) });
}
