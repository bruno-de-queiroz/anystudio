import { MAX_SCENE_SECONDS, MIN_FRAME_SECONDS } from './constants';
import { isFlat } from './curve';
import { clipsOf, sceneFrames } from './film';
import { clamp } from '../shared';
import { pluralize } from './math';
import { shareLength } from './share';
import type { FilmData, Frame, FlowMode, Curve, Scene, SceneFlow } from './types';

export function sceneFlowOf(film: FilmData, scene: Scene): SceneFlow {
  return { frames: sceneFrames(film, scene), pace: scene.pace, speed: scene.speed };
}

export const withCurve = (flow: SceneFlow, mode: FlowMode, curve: Curve): SceneFlow => ({ ...flow, [mode]: curve });

export function paceFrames(flow: SceneFlow, weightsBefore: number[], len: number): SceneFlow {
  const durations = shareLength(weightsBefore, flow.pace, len);
  return { ...flow, frames: flow.frames.map((f, i) => ({ ...f, dur: durations[i] })) };
}

export function tidyFlow(flow: SceneFlow): SceneFlow {
  const next: SceneFlow = { ...flow };
  if (isFlat(flow.speed) && flow.speed?.length === 2) delete next.speed;
  if (isFlat(flow.pace) && flow.pace?.length === 2) delete next.pace;
  return next;
}

export const flowSnapshot = (flow: SceneFlow): string =>
  JSON.stringify([flow.pace, flow.speed, flow.frames.map((f) => f.dur)]);

export const changedDurationCount = (before: readonly number[], after: readonly Frame[]): number =>
  before.filter((d, i) => d != after[i].dur).length;

export function unrenderedClipCount(film: FilmData, frames: readonly Frame[]): number {
  const mine = new Set(frames);
  return clipsOf(film).filter((c) => c.some((f) => mine.has(f)) && !film.rendered(c)).length;
}

export function changeMessage(changed: number, unrendered: number): string {
  if (!changed) return 'The flow of this scene changed';
  const needs = unrendered > 1 ? 'clips need' : 'clip needs';
  const rendering = unrendered > 0 ? `, ${unrendered} ${needs} rendering again` : '';
  return `${pluralize(changed, 'frame')} changed length${rendering}`;
}

export function lengthFromInput(value: string | number, currentLen: number, frameCount: number): number {
  return clamp(Number(value) || currentLen, frameCount * MIN_FRAME_SECONDS, MAX_SCENE_SECONDS);
}

export function applyFlow(film: FilmData, sceneId: number, flow: SceneFlow): FilmData {
  const byId = new Map(flow.frames.map((f) => [f.id, f] as const));
  const scenes = film.scenes.map((s) => {
    if (s.id !== sceneId) return s;
    const { pace: _pace, speed: _speed, ...rest } = s;
    return { ...rest, ...(flow.pace && { pace: flow.pace }), ...(flow.speed && { speed: flow.speed }) };
  });
  return { ...film, scenes, frames: film.frames.map((f) => byId.get(f.id) ?? f) };
}

export function finishEdit(
  film: FilmData,
  sceneId: number,
  before: SceneFlow,
  after: SceneFlow,
): { film: FilmData; message: string | null } {
  const tidy = tidyFlow(after);
  const next = applyFlow(film, sceneId, tidy);
  if (flowSnapshot(before) === flowSnapshot(tidy)) return { film: next, message: null };
  const changed = changedDurationCount(
    before.frames.map((f) => f.dur),
    tidy.frames,
  );
  const newlyUnrendered = unrenderedClipCount(next, tidy.frames) - unrenderedClipCount(film, before.frames);
  return { film: next, message: changeMessage(changed, newlyUnrendered) };
}
