import { closedRoom, type Corner, type RoomSize } from '../../lib/stage';
import type { Id } from '../../model';
import { keepViews, paintRoom, roomOf, shapeRoom, serverApi, stageResources } from '../../stage';
import { useAsset, useFilmActions, useFilmStore, useJobActions, useJobs, useOverlayActions } from '../../state';

/** The panorama of a closed room. A place outdoors, or one that was never measured, has none. */
export function usePanorama(asset: Id | undefined, state: Id | undefined) {
  const found = useAsset(asset ?? '');
  const room = roomOf(found?.states.find((s) => s.id === state));
  const job = useJobs((all) => all.find((j) => ['cleared', 'depth', 'outlines', 'pano'].includes(j.kind) && j.asset === asset && j.state === state));
  const jobs = useJobActions();
  const film = useFilmActions();
  const store = useFilmStore();
  const { fail, toast } = useOverlayActions();
  if (!asset || !state || found?.t !== 'Background' || !room?.geo.box) return undefined;
  const run = (work: typeof paintRoom) => {
    const ctx = { id: store.get().id!, project: () => store.get().project, film, jobs, api: serverApi, resources: stageResources(), toast };
    work(ctx, asset, state).catch(fail);
  };
  return { closed: closedRoom(room.geo), file: room.pano, job, paint: () => run(paintRoom), keep: () => run(keepViews), shape: (to: RoomSize | Corner[]) => run((ctx) => shapeRoom(ctx, asset, state, to)) };
}
