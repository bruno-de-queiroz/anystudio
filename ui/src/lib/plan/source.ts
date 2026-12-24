import type { PlacedPlan, PlanAsset, PlanScene } from './types';

export function hasRealSet(scene: PlanScene | null | undefined, assets: readonly PlanAsset[]): boolean {
  const set = scene?.d.art?.set;
  return Boolean(assets.find((asset) => asset.n === set)?.d3);
}

export function planSceneOf(scene: PlanScene | null | undefined, scenes: readonly PlanScene[]): PlanScene | null {
  if (!scene) return null;
  if (scene.plan) return scene;
  const set = scene.d.art?.set;
  if (!set) return null;
  return scenes.find((other) => other.plan && other.d.art?.set === set) ?? null;
}

export function planOf(scene: PlanScene | null | undefined, scenes: readonly PlanScene[]): PlacedPlan | undefined {
  return planSceneOf(scene, scenes)?.plan;
}

export function hasMap(scene: PlanScene | null | undefined, assets: readonly PlanAsset[], scenes: readonly PlanScene[]): boolean {
  return hasRealSet(scene, assets) || Boolean(planOf(scene, scenes));
}
