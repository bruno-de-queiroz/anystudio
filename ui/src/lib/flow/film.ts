import type { FilmData, Frame, JoinTo, Scene } from './types';

/* the scene with this id, if there is one */
export const sceneOf = (film: FilmData, id: number): Scene | undefined => film.scenes.find((s) => s.id === id);

/* the frames of one scene, in film order */
export const sceneFrames = (film: FilmData, scene: Scene): Frame[] => film.frames.filter((f) => f.sc === scene.id);

/* only the scenes that have frames */
export const scenesWithFrames = (film: FilmData): Scene[] => film.scenes.filter((s) => sceneFrames(film, s).length > 0);

/* the join of a frame to the next one, if H3 makes a clip of the two */
export const joinOf = (film: FilmData, f: Frame): JoinTo | undefined => film.joins[f.id];

/* a clip is a run of frames. A frame with no join ends its clip, and the last frame always does */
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

/* the clip that holds a frame */
export const clipWith = (film: FilmData, f: Frame): Frame[] | undefined => clipsOf(film).find((c) => c.includes(f));

/* true when the next frame belongs to another scene. An unknown frame looks at the first one, as the old code did */
export function isLastOfScene(film: FilmData, f: Frame): boolean {
  const next = film.frames[film.frames.indexOf(f) + 1];
  return !!next && next.sc !== f.sc;
}
