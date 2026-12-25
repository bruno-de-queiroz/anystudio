import { closedRoom } from '../../lib/stage';
import type { Id } from '../../model';
import { paintRoom, roomOf, serverApi, stageResources } from '../../stage';
import { useAsset, useFilmActions, useFilmStore, useJobActions, useJobs, useOverlayActions } from '../../state';

/** The panorama of a closed room. A place outdoors, or one that was never measured, has none. */
export function usePanorama(asset: Id, state: Id) {
  const found = useAsset(asset);
  const room = roomOf(found?.states.find((s) => s.id === state));
  const job = useJobs((all) => all.find((j) => j.kind === 'pano' && j.asset === asset && j.state === state));
  const jobs = useJobActions();
  const film = useFilmActions();
  const store = useFilmStore();
  const { fail, toast } = useOverlayActions();
  if (found?.t !== 'Background' || !room || !closedRoom(room.geo)) return undefined;
  const paint = () => {
    const ctx = { id: store.get().id!, project: () => store.get().project, film, jobs, api: serverApi, resources: stageResources(), toast };
    paintRoom(ctx, asset, state).catch(fail);
  };
  return { file: room.pano, job, paint };
}
