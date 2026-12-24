/* One scene's flow: its frames and its two curves. Edits return a new SceneFlow, and applyFlow writes it back into the film */
import { MAX_SCENE_SECONDS, MIN_FRAME_SECONDS } from './constants';
import { isFlat } from './curve';
import { clipsOf, sceneFrames } from './film';
import { clamp } from '../shared';
import { pluralize } from './math';
import { shareLength } from './share';
import type { FilmData, Frame, FlowMode, Curve, Scene, SceneFlow } from './types';

/* the flow of one scene, as stored in the film */
export function sceneFlowOf(film: FilmData, scene: Scene): SceneFlow {
  return { frames: sceneFrames(film, scene), pace: scene.pace, speed: scene.speed };
}

/* the same flow with one curve replaced */
export const withCurve = (flow: SceneFlow, mode: FlowMode, curve: Curve): SceneFlow => ({ ...flow, [mode]: curve });

/* the frames take the lengths the pacing curve gives them. The weights are taken before the curve changed, as the old code did */
export function paceFrames(flow: SceneFlow, weightsBefore: number[], len: number): SceneFlow {
  const durations = shareLength(weightsBefore, flow.pace, len);
  return { ...flow, frames: flow.frames.map((f, i) => ({ ...f, dur: durations[i] })) };
}

/* a flat curve with two points does nothing, so it is removed from the scene */
export function tidyFlow(flow: SceneFlow): SceneFlow {
  const next: SceneFlow = { ...flow };
  if (isFlat(flow.speed) && flow.speed?.length === 2) delete next.speed;
  if (isFlat(flow.pace) && flow.pace?.length === 2) delete next.pace;
  return next;
}

/* the state of a flow as text, to see whether an edit changed anything */
export const flowSnapshot = (flow: SceneFlow): string =>
  JSON.stringify([flow.pace, flow.speed, flow.frames.map((f) => f.dur)]);

/* how many frames have another length than before */
export const changedDurationCount = (before: readonly number[], after: readonly Frame[]): number =>
  before.filter((d, i) => d != after[i].dur).length;

/* how many clips of the film hold one of these frames and have no render yet */
export function unrenderedClipCount(film: FilmData, frames: readonly Frame[]): number {
  const mine = new Set(frames);
  return clipsOf(film).filter((c) => c.some((f) => mine.has(f)) && !film.rendered(c)).length;
}

/* the message after a change: how many frames changed length and how many clips need rendering again */
export function changeMessage(changed: number, unrendered: number): string {
  if (!changed) return 'The flow of this scene changed';
  const needs = unrendered > 1 ? 'clips need' : 'clip needs';
  const rendering = unrendered > 0 ? `, ${unrendered} ${needs} rendering again` : '';
  return `${pluralize(changed, 'frame')} changed length${rendering}`;
}

/* the Length field: a typed value in seconds, kept to what the frames allow */
export function lengthFromInput(value: string | number, currentLen: number, frameCount: number): number {
  return clamp(Number(value) || currentLen, frameCount * MIN_FRAME_SECONDS, MAX_SCENE_SECONDS);
}

/* the film with one scene's flow written in: its frames by id and its two curves. Curves that are not set stay unset */
export function applyFlow(film: FilmData, sceneId: number, flow: SceneFlow): FilmData {
  const byId = new Map(flow.frames.map((f) => [f.id, f] as const));
  const scenes = film.scenes.map((s) => {
    if (s.id !== sceneId) return s;
    const { pace: _pace, speed: _speed, ...rest } = s;
    return { ...rest, ...(flow.pace && { pace: flow.pace }), ...(flow.speed && { speed: flow.speed }) };
  });
  return { ...film, scenes, frames: film.frames.map((f) => byId.get(f.id) ?? f) };
}

/* the end of one edit, as the old code did it: drop flat leftovers, write the scene, and say what changed. The message is null when nothing did */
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
