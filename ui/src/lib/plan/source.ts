import type { PlacedPlan, PlanAsset, PlanScene } from './types';

/* Which floor plan belongs to a scene. Scenes in the same set share one plan. */

/** Does the scene's set have a 3D model? */
export function hasRealSet(scene: PlanScene | null | undefined, assets: readonly PlanAsset[]): boolean {
  const set = scene?.d.art?.set;
  return Boolean(assets.find((asset) => asset.n === set)?.d3);
}

/** The scene that holds the plan for this scene: itself, or another scene of the same set that has one. */
export function planSceneOf(scene: PlanScene | null | undefined, scenes: readonly PlanScene[]): PlanScene | null {
  if (!scene) return null;
  if (scene.plan) return scene;
  const set = scene.d.art?.set;
  if (!set) return null;
  return scenes.find((other) => other.plan && other.d.art?.set === set) ?? null;
}

/** The floor plan picture of this scene, if any. */
export function planOf(scene: PlanScene | null | undefined, scenes: readonly PlanScene[]): PlacedPlan | undefined {
  return planSceneOf(scene, scenes)?.plan;
}

/** Does the scene show a map at all: a 3D set, or a floor plan? */
export function hasMap(scene: PlanScene | null | undefined, assets: readonly PlanAsset[], scenes: readonly PlanScene[]): boolean {
  return hasRealSet(scene, assets) || Boolean(planOf(scene, scenes));
}
