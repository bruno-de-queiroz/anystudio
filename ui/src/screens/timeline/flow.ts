/**
 * The timeline's values, worked out from the film. The flow lib reads a FilmData, so each project is made into
 * one once and kept with it: the same project object gives the same answers, and a change makes new ones.
 */
import {
  filmSaysText, flowSaysText, frameSpans, transitionLabel,
  type Curve, type Frame as FlowFrame, type FilmData, type JoinTo, type Transition,
} from '../../lib/flow';
import { rendered, type Clip } from '../../lib/prompts/clip';
import type { Project } from '../../model';
import { clipView } from '../clip/state';

const films = new WeakMap<Project, FilmData>();

/** A field the model keeps beside the typed ones: a scene's curve, a frame's join. */
/** The length of a frame in seconds, as the model keeps it. */
export const durOf = (f: object): number => Number(field(f, 'dur')) || 0;

const field = <T>(o: object | undefined, key: string): T | undefined => (o as Record<string, unknown> | undefined)?.[key] as T | undefined;

export function filmOf(p: Project): FilmData {
  let film = films.get(p);
  if (!film) {
    const view = clipView(p);
    const renders = Object.keys(view.film.renders).length > 0;
    film = {
      frames: p.frames.map((f) => ({ id: f.id, sc: f.sc, dur: durOf(f) })),
      scenes: p.scenes.map((s) => ({
        id: s.id,
        out: field<Transition>(s, 'out'),
        pace: field<Curve>(s, 'pace'),
        speed: field<Curve>(s, 'speed'),
      })),
      // the joins of the film, by frame id: the shell keeps them in trans
      joins: (field<Record<number, JoinTo>>(p, 'trans') ?? {}) as FilmData['joins'],
      // a clip is rendered when the clip texts find its file among the renders
      rendered: (clip) => (renders ? rendered(view, clip as unknown as Clip) : undefined),
    };
    films.set(p, film);
  }
  return film;
}

const spans = new WeakMap<Project, ReturnType<typeof frameSpans>>();
export const spansOf = (p: Project) => {
  let s = spans.get(p);
  if (!s) spans.set(p, (s = frameSpans(filmOf(p))));
  return s;
};

/** The frames of a scene in the film's flow order, as the flow lib reads them. */
export const sceneFramesOf = (film: FilmData, scene: number): FlowFrame[] => film.frames.filter((f) => f.sc === scene);

/** The count and the text under a scene's name, e.g. "4 frames" or "12 s plays in 9 s". Equal texts draw nothing. */
export function sceneSummary(p: Project, scene: number): { n: number; text: string } {
  const film = filmOf(p);
  const frames = sceneFramesOf(film, scene);
  return { n: frames.length, text: frames.length ? flowSaysText(film, frames, 'pace', 'scene') : '' };
}

export const filmText = (p: Project): string => filmSaysText(filmOf(p));

/** Where a frame's scene starts in the film's frame list, so that a new frame lands inside it. */
export function endOfScene(p: Project, scene: number): number {
  const order = p.scenes.map((s) => s.id);
  const later = new Set(order.slice(order.indexOf(scene) + 1));
  const first = p.frames.findIndex((f) => later.has(f.sc));
  return first < 0 ? p.frames.length : first;
}

/** The label of the transition after a frame, or undefined for the last frame of the film. */
export function gapLabel(p: Project, frame: number): string | undefined {
  const film = filmOf(p);
  const f = film.frames.find((x) => x.id === frame);
  if (!f || film.frames.at(-1)?.id === frame) return undefined;
  return transitionLabel(film, f);
}

/** The frame after this one in the film, and whether it starts a new scene. */
export function nextFrame(p: Project, frame: number): { id: number; scene: boolean } | undefined {
  const i = p.frames.findIndex((f) => f.id === frame);
  const next = p.frames[i + 1];
  return next && { id: next.id, scene: next.sc !== p.frames[i]!.sc };
}

/** Frame ids of a scene, in order. */
export const framesIn = (p: Project, scene: number): number[] => p.frames.filter((f) => f.sc === scene).map((f) => f.id);

/** The seconds of a scene's frames in the film's own length, for the length field. */
export const sceneSeconds = (p: Project, scene: number): number[] => p.frames.filter((f) => f.sc === scene).map(durOf);

/** A scene's curve, speed and frames as the flow lib takes them, for an edit that starts here. */
export function flowOf(p: Project, scene: number) {
  const film = filmOf(p);
  const s = film.scenes.find((x) => x.id === scene);
  return { pace: s?.pace, speed: s?.speed, frames: sceneFramesOf(film, scene) };
}

/** The index a move needs: `to` is where it lands in the list before the item is taken out of `from`. */
export const landing = (from: number, to: number) => (from < to ? to - 1 : to);
