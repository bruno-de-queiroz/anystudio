import { memo, useState } from 'react';
import { Button, Dialog, IconButton, JobProgress, SectionHeader, ZoomImage } from '../../components';
import { closedRoom } from '../../lib/stage';
import type { Id } from '../../model';
import { paintRoom, roomOf, serverApi, stageResources } from '../../stage';
import { saysJob, useAsset, useFilmActions, useFilmStore, useJobActions, useJobs, useOverlayActions } from '../../state';
import { useFiles } from '../library/files';

/** The panorama of a closed room. A room outdoors, or one that was never measured, has none. */
export const WholeRoom = memo(({ asset, state, busy }: { asset: Id; state: Id; busy: boolean }) => {
  const room = roomOf(useAsset(asset)?.states.find((s) => s.id === state));
  const job = useJobs((all) => all.find((j) => j.kind === 'pano' && j.asset === asset && j.state === state));
  const jobs = useJobActions();
  const film = useFilmActions();
  const store = useFilmStore();
  const files = useFiles();
  const { fail, toast } = useOverlayActions();
  const [open, setOpen] = useState(false);
  if (!room || !closedRoom(room.geo)) return null;

  const src = files.src(room.pano);
  const paint = () => {
    const ctx = { id: store.get().id!, project: () => store.get().project, film, jobs, api: serverApi, resources: stageResources(), toast };
    paintRoom(ctx, asset, state).catch(fail);
  };
  return (
    <div className="tw:mb-10" data-room="">
      <SectionHeader title="Whole room">
        <Button variant="bare" icon="again" disabled={busy || !!job} onClick={paint} data-a="paintRoom">
          {src ? 'Paint again' : 'Paint now'}
        </Button>
      </SectionHeader>
      <p className="tw:mt-0 tw:mb-8 tw:text-sm tw:text-dim">
        {src ? 'What a camera sees beyond the picture above comes from here.' : 'Painted when a frame first looks at this room from another camera.'}
      </p>
      {(src || job) && (
        <div className="tw:relative tw:grid tw:aspect-[2/1] tw:max-w-560 tw:place-items-center tw:overflow-hidden tw:rounded-md tw:bg-picture">
          {src && (
            <button type="button" className="tw:absolute tw:inset-0 tw:cursor-zoom-in tw:border-0 tw:bg-transparent tw:p-0" aria-label="Show the whole room larger" onClick={() => setOpen(true)}>
              <img className="tw:block tw:size-full" src={src} alt="" />
            </button>
          )}
          {job && <JobProgress uid={job.uid} says={saysJob(job)} />}
        </div>
      )}
      {open && src && (
        <Dialog open onClose={() => setOpen(false)} title="Whole room" size="view" tools={<IconButton icon="x" label="Close" onClick={() => setOpen(false)} />}>
          <ZoomImage src={src} alt="The whole room, all the way around" />
        </Dialog>
      )}
    </div>
  );
});
