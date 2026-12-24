import {
  DEFAULT_TRANSITION_SECONDS,
  MAX_FX_CLIP_DIVISOR,
  MAX_FX_SECONDS,
  MIN_TRANSITION_SECONDS,
} from './constants';
import { clipsOf, clipWith, isLastOfScene, joinOf, sceneOf } from './film';
import { clamp } from '../shared';
import { roundTenth, sumSeconds } from './math';
import { clipFilmSeconds } from './timing';
import type { FilmData, Frame, JoinTo, Scene, Transition } from './types';

export const FX_NAMES: Record<string, string> = {
  dissolve: 'Dissolve',
  black: 'Fade through black',
  white: 'Fade through white',
  wipe: 'Wipe',
};

export const FX_CHOICES: [string, string][] = [['', 'Hard cut'], ...Object.entries(FX_NAMES)];

export function filmEffectAfter(film: FilmData, f: Frame): Transition | null {
  if (!isLastOfScene(film, f) || joinOf(film, f)) return null;
  const out = sceneOf(film, f.sc)?.out;
  return out && FX_NAMES[out.k] ? out : null;
}

export function filmEffectSeconds(film: FilmData, f: Frame): number {
  const x = filmEffectAfter(film, f);
  if (!x) return 0;
  const clips = clipsOf(film);
  const i = clips.findIndex((c) => c.includes(f));
  const half = MAX_FX_CLIP_DIVISOR;
  return Math.min(
    x.len,
    clipFilmSeconds(film, clips[i]) / half,
    clipFilmSeconds(film, clips[i + 1]) / half,
  );
}

export function transitionLabel(film: FilmData, f: Frame): string {
  const text = joinOf(film, f)?.text;
  if (text) return text;
  const x = filmEffectAfter(film, f);
  return x ? `${FX_NAMES[x.k]}, ${roundTenth(x.len)} s` : 'Hard cut';
}

export const isJoined = (film: FilmData, f: Frame): boolean =>
  !!joinOf(film, f) || !!filmEffectAfter(film, f);

export const sceneNumber = (film: FilmData, scene: Scene): number => film.scenes.indexOf(scene) + 1;

export function nextSceneNumber(film: FilmData, f: Frame): number {
  if (!isLastOfScene(film, f)) return 0;
  const next = film.frames[film.frames.indexOf(f) + 1];
  return film.scenes.findIndex((s) => s.id === next.sc) + 1;
}

export const parseSeconds = (value: string | number): number => Number(value) || DEFAULT_TRANSITION_SECONDS;

export interface TransitionChange {
  scene?: Transition | null;
  join?: JoinTo | null;
}

export type TransitionChoice =
  | { mode: 'fx'; kind: string; len: string | number }
  | { mode: 'h3'; text: string; len: string | number };

export function chooseTransition(choice: TransitionChoice): TransitionChange {
  const len = parseSeconds(choice.len);
  if (choice.mode === 'fx') {
    return {
      scene: choice.kind ? { k: choice.kind, len: clamp(len, MIN_TRANSITION_SECONDS, MAX_FX_SECONDS) } : null,
      join: null,
    };
  }
  const text = choice.text.trim();
  if (!text) return { join: null };
  return { scene: null, join: { text, len: Math.max(MIN_TRANSITION_SECONDS, len) } };
}

export interface JoinSpan {
  fromScene: number;
  toScene: number;
  frames: Frame[];
  seconds: number;
  firstFrame: number;
  lastFrame: number;
  kind: string;
}

export function joinSpan(film: FilmData, f: Frame): JoinSpan {
  const scene = sceneOf(film, f.sc);
  const next = film.frames[film.frames.indexOf(f) + 1];
  const here = clipWith(film, f) ?? [];
  const after = joinOf(film, f) ? [] : (clipWith(film, next) ?? []);
  const frames = [...here, ...after];
  return {
    fromScene: scene ? sceneNumber(film, scene) : 0,
    toScene: film.scenes.findIndex((s) => s.id === next.sc) + 1,
    frames,
    seconds: roundTenth(sumSeconds(frames)),
    firstFrame: film.frames.indexOf(frames[0]) + 1,
    lastFrame: film.frames.indexOf(frames[frames.length - 1]) + 1,
    kind: scene?.out?.k || '',
  };
}

export function applyTransition(film: FilmData, frameId: number, choice: TransitionChoice): FilmData {
  const f = film.frames.find((x) => x.id === frameId);
  if (!f) return film;
  const change = chooseTransition(choice);
  const joins = { ...film.joins };
  if (change.join) joins[f.id] = change.join;
  else delete joins[f.id];
  const scenes = film.scenes.map((s) => {
    if (s.id !== f.sc || change.scene === undefined) return s;
    const { out: _out, ...rest } = s;
    return change.scene ? { ...rest, out: change.scene } : rest;
  });
  return { ...film, joins, scenes };
}
