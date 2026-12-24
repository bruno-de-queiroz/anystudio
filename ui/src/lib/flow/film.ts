import type { FilmData, Frame, JoinTo, Scene } from './types';

export const sceneOf = (film: FilmData, id: number): Scene | undefined => film.scenes.find((s) => s.id === id);

export const sceneFrames = (film: FilmData, scene: Scene): Frame[] => film.frames.filter((f) => f.sc === scene.id);

export const scenesWithFrames = (film: FilmData): Scene[] => film.scenes.filter((s) => sceneFrames(film, s).length > 0);

export const joinOf = (film: FilmData, f: Frame): JoinTo | undefined => film.joins[f.id];

export function clipsOf(film: FilmData): Frame[][] {
  const clips: Frame[][] = [];
  let current: Frame[] = [];
  film.frames.forEach((f, i) => {
    current.push(f);
    if (!joinOf(film, f) || i === film.frames.length - 1) {
      clips.push(current);
      current = [];
    }
  });
  return clips;
}

export const clipWith = (film: FilmData, f: Frame): Frame[] | undefined => clipsOf(film).find((c) => c.includes(f));

export function isLastOfScene(film: FilmData, f: Frame): boolean {
  const next = film.frames[film.frames.indexOf(f) + 1];
  return !!next && next.sc !== f.sc;
}
