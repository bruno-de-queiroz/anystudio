import {
  filmSaysText, frameSpans, transitionLabel,
  type Curve, type Frame as FlowFrame, type FilmData, type JoinTo, type Transition,
} from '../../lib/flow';
import { rendered, type Clip } from '../../lib/prompts/clip';
import type { Project } from '../../model';
import { clipView } from '../clip/state';

const films = new WeakMap<Project, FilmData>();

const field = <T>(o: object | undefined, key: string): T | undefined => (o as Record<string, unknown> | undefined)?.[key] as T | undefined;

export const durOf = (f: object): number => Number(field(f, 'dur')) || 0;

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
      joins: (field<Record<number, JoinTo>>(p, 'trans') ?? {}) as FilmData['joins'],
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

export const sceneFramesOf = (film: FilmData, scene: number): FlowFrame[] => film.frames.filter((f) => f.sc === scene);

export const filmText = (p: Project): string => filmSaysText(filmOf(p));

export function endOfScene(p: Project, scene: number): number {
  const order = p.scenes.map((s) => s.id);
  const later = new Set(order.slice(order.indexOf(scene) + 1));
  const first = p.frames.findIndex((f) => later.has(f.sc));
  return first < 0 ? p.frames.length : first;
}

export function gapLabel(p: Project, frame: number): string | undefined {
  const film = filmOf(p);
  const f = film.frames.find((x) => x.id === frame);
  if (!f || film.frames.at(-1)?.id === frame) return undefined;
  return transitionLabel(film, f);
}

export function nextFrame(p: Project, frame: number): { id: number; scene: boolean } | undefined {
  const i = p.frames.findIndex((f) => f.id === frame);
  const next = p.frames[i + 1];
  return next && { id: next.id, scene: next.sc !== p.frames[i]!.sc };
}

export const framesIn = (p: Project, scene: number): number[] => p.frames.filter((f) => f.sc === scene).map((f) => f.id);

export const sceneSeconds = (p: Project, scene: number): number[] => p.frames.filter((f) => f.sc === scene).map(durOf);

export function flowOf(p: Project, scene: number) {
  const film = filmOf(p);
  const s = film.scenes.find((x) => x.id === scene);
  return { pace: s?.pace, speed: s?.speed, frames: sceneFramesOf(film, scene) };
}

export const landing = (from: number, to: number) => (from < to ? to - 1 : to);
