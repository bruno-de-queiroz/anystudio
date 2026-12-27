import { useMemo, useSyncExternalStore } from 'react';
import type { Project } from '../model';
import { atHome, homeCam, type Resources, type StageScene } from '../lib/stage';
import { shallow, useFilm, useFileSrc, useResolved } from '../state';
import { pinsIn, placeRoom, placeState, propsOf, sceneOf, stageFrame, stageResolved, wallsOf, type StageFrame } from './scene';

const pinsOf = (p: Project, id: number) => {
  const stage = stageFrame(p, id)?.stage;
  const scenario = placeState(p, stageResolved(p, id), stage?.n);
  return { scenario, stage };
};

/** The props of the scenario of a frame, where they stand in it. all: also the ones that were taken out of it. */
export function useFrameProps(id: number) {
  const { scenario, stage } = useFilm((s) => pinsOf(s.project, id), shallow);
  const assets = useFilm((s) => s.project.assets);
  return useMemo(() => {
    const pins = pinsIn(scenario, stage);
    return { ...propsOf(assets, scenario && { ...scenario, props: pins }), all: propsOf(assets, scenario).cast };
  }, [assets, scenario, stage]);
}

export function useFrameScene(id: number) {
  const cast = useResolved({ level: 'frame', id });
  const pick = <T,>(of: (f: StageFrame | undefined) => T) => (s: Parameters<Parameters<typeof useFilm>[0]>[0]) => of(stageFrame(s.project, id));
  const camera = useFilm(pick((f) => f?.cam), shallow);
  const who = useFilm(pick((f) => f?.stage?.who));
  const placed = useFilm(pick((f) => f?.stage?.n));
  const selected = useFilm(pick((f) => f?.stage?.sel)) ?? '';
  const geo = useFilm(pick((f) => f?.geo));
  const walls = useFilm((s) => wallsOf(stageFrame(s.project, id), stageResolved(s.project, id)));
  const room = useFilm((s) => placeRoom(s.project, stageResolved(s.project, id), stageFrame(s.project, id)?.stage));
  const scenario = useFilm((s) => placeState(s.project, stageResolved(s.project, id), stageFrame(s.project, id)?.stage?.n));
  const format = useFilm((s) => (s.project.film as { format?: string }).format);
  const bare = useFilm((s) => !!(s.project.film as { bare?: boolean }).bare);
  const src = useFileSrc();
  const props = useFrameProps(id);
  const everyone = useMemo(() => ({ ...who, ...props.who }), [who, props]);
  const scene = useMemo(
    () => sceneOf({ camera, format, cast: [...cast.filter((r) => !props.who[r.asset.id]), ...props.cast], room, who: everyone, geo, walls, src }),
    [camera, format, cast, room, props, everyone, geo, walls, src],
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
