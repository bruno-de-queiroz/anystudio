import { useMemo, useSyncExternalStore } from 'react';
import { atHome, homeCam, type Resources, type StageScene } from '../lib/stage';
import { shallow, useFilm, useFileSrc, useResolved } from '../state';
import { placeRoom, placeState, sceneOf, stageFrame, stageResolved, wallsOf, type StageFrame } from './scene';

export function useFrameScene(id: number) {
  const cast = useResolved({ level: 'frame', id });
  const pick = <T,>(of: (f: StageFrame | undefined) => T) => (s: Parameters<Parameters<typeof useFilm>[0]>[0]) => of(stageFrame(s.project, id));
  const camera = useFilm(pick((f) => f?.cam), shallow);
  const who = useFilm(pick((f) => f?.stage?.who));
  const placed = useFilm(pick((f) => f?.stage?.n));
  const selected = useFilm(pick((f) => f?.stage?.sel)) ?? '';
  const geo = useFilm(pick((f) => f?.geo));
  const walls = useFilm((s) => wallsOf(stageFrame(s.project, id), stageResolved(s.project, id)));
  const room = useFilm((s) => placeRoom(s.project, stageResolved(s.project, id), stageFrame(s.project, id)?.stage?.n));
  const scenario = useFilm((s) => placeState(s.project, stageResolved(s.project, id), stageFrame(s.project, id)?.stage?.n));
  const format = useFilm((s) => (s.project.film as { format?: string }).format);
  const bare = useFilm((s) => !!(s.project.film as { bare?: boolean }).bare);
  const src = useFileSrc();
  const scene = useMemo(
    () => sceneOf({ camera, format, cast, room, who, geo, walls, src }),
    [camera, format, cast, room, who, geo, walls, src],
  );
  return { scene, cast, scenario, room, who, placed, selected, bare };
}

export function useOwnPlace(scene: StageScene, resources: Resources): boolean {
  const atPicture = useSyncExternalStore(
    (listen) => resources.subscribe(listen),
    () => {
      const picture = scene.place && resources.picture(scene.place.url);
      return !picture || atHome(scene, picture);
    },
  );
  return !!scene.place && !(homeCam(scene.camera, scene.place.cam) && atPicture);
}
