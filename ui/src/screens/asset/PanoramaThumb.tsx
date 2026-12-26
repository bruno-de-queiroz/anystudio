import { useState } from 'react';
import { Button, Dialog, IconButton, JobProgress, ZoomImage } from '../../components';
import type { Id } from '../../model';
import { saysJob, useFileSrc } from '../../state';
import { usePanorama } from './usePanorama';

/** The panorama that the camera view of a closed room is standing in, in the corner of that view. */
export function PanoramaThumb({ asset, state }: { asset: Id; state: Id }) {
  const room = usePanorama(asset, state);
  const src = useFileSrc();
  const [open, setOpen] = useState(false);
  if (!room?.closed) return null;
  const { file, job, paint } = room;
  const again = (
    <Button variant="over" small className="tw:justify-center tw:leading-normal!" disabled={!!job} title={file ? 'Paint the whole room again' : 'Paint the whole room, all around'} onClick={paint} data-a="paintRoom">
      {file ? 'Paint again' : 'Paint panorama'}
    </Button>
  );
  return (
    <div className="tw:absolute tw:right-8 tw:bottom-8 tw:z-1 tw:grid tw:w-[26%] tw:gap-6" data-panorama="">
      {(file || job) && (
        <div className="tw:relative tw:aspect-[2] tw:overflow-hidden tw:rounded-md tw:border tw:border-edge tw:bg-picture">
          {file && (
            <Button variant="bare" title="See the whole panorama" className="tw:block tw:size-full tw:p-0!" onClick={() => setOpen(true)} data-a="seePanorama">
              <img className="tw:size-full tw:object-cover" src={src(file)} alt="The whole room as a panorama" />
            </Button>
          )}
          {job && <JobProgress uid={job.uid} says={saysJob(job)} small />}
        </div>
      )}
      {again}
      {open && (
        <Dialog open onClose={() => setOpen(false)} label="Panorama" size="view">
          <div className="tw:mb-10 tw:flex tw:justify-end">
            <IconButton icon="x" label="Close" onClick={() => setOpen(false)} />
          </div>
          <ZoomImage src={src(file)} alt="The whole room as a panorama" />
        </Dialog>
      )}
    </div>
  );
}
