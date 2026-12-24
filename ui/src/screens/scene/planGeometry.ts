/* The scene from above as numbers: where the cameras and people stand on the map, and how the floor plan is drawn at a pose. */
import {
  DEFAULT_AREA_M,
  layoutFrames,
  planCorners,
  planOf,
  planSceneOf,
  MAP_HEIGHT_BIG,
  MAP_WIDTH,
  type CameraPose,
  type LayoutFrame,
  type PlacedPlan,
  type PlanLayout,
  type PlanPose,
  type PlanView,
} from '../../lib/plan';
import { backgroundOf, type Asset, type Frame, type Id, type Project } from '../../model';

export const MAP_SIZE = { width: MAP_WIDTH, height: MAP_HEIGHT_BIG };

/** The shape the layout reads from a frame: its camera, its lens and its figures. */
interface FrameShape {
  cam?: CameraPose & { lens?: number };
  figs?: { n: Id; j?: number[][] }[];
}

/** A frame's number in the film, the lens and the frame's id, in the order the map draws them. */
export interface MapFrame {
  id: number;
  number: number;
  lens: number;
}

export interface SceneMap {
  layout: PlanLayout;
  frames: MapFrame[];
}

/** The scene's frames that have a camera, put on the map. The map fits the plan, or the default room without one. */
export function sceneMap(frames: readonly Frame[], assets: readonly Asset[], sceneId: number, plan?: PlacedPlan): SceneMap {
  const names = new Map(assets.map((a) => [a.id, a.n]));
  const all = frames.map((f, i) => ({ f, number: i + 1 }));
  const list: LayoutFrame[] = [];
  const mapFrames: MapFrame[] = [];
  for (const { f, number } of all) {
    if (f.sc !== sceneId) continue;
    const shape = f as unknown as FrameShape;
    if (!shape.cam) continue;
    mapFrames.push({ id: f.id, number, lens: shape.cam.lens ?? 35 });
    list.push({
      number,
      cam: shape.cam,
      figures: (shape.figs ?? []).map((g) => ({ name: names.get(g.n) ?? g.n, joints: g.j?.length ? g.j : null })),
    });
  }
  const fixed = plan ? planCorners(plan) : DEFAULT_AREA_M;
  return { layout: layoutFrames(list, fixed, MAP_SIZE), frames: mapFrames };
}

/** The transform of the floor plan group: moved to its pose, turned, and scaled by `grow` (a size drag keeps the first size). */
export function planTransform(pose: PlanPose, view: PlanView, grow = 1): string {
  const [x, y] = view.toMap(pose.x, pose.y);
  return `translate(${x} ${y}) rotate(${pose.r}) scale(${grow})`;
}

/** The scenes as the floor plan rules read them: a plan, and the name of the set (its background). */
function planScenes(p: Project) {
  return p.scenes.map((s) => {
    const set = backgroundOf(p, s);
    return {
      id: s.id,
      plan: s.plan as PlacedPlan | undefined,
      d: { art: { set: set ? p.assets.find((a) => a.id === set)?.n : undefined } },
    };
  });
}

/** The scene that keeps the plan of this scene: itself, or another scene of its set that has one. */
export function planOwnerId(p: Project, sceneId: number): number | undefined {
  const scenes = planScenes(p);
  const me = scenes.find((s) => s.id === sceneId);
  return me ? planSceneOf(me, scenes)?.id : undefined;
}

/** The floor plan this scene shows, if any. */
export function planFor(p: Project, sceneId: number): PlacedPlan | undefined {
  const scenes = planScenes(p);
  const me = scenes.find((s) => s.id === sceneId);
  return me ? planOf(me, scenes) : undefined;
}

/** The height of a picture per width, read from the picture itself. */
export function imageRatio(src: string): Promise<number> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image.naturalHeight / image.naturalWidth);
    image.onerror = () => reject(new Error(`No picture at ${src}`));
    image.src = src;
  });
}
