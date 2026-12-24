import { memo, useState } from 'react';
import { IconButton, JobProgress, PictureStage } from '../../components';
import { saysJob, useFileSrc, useFrameJob } from '../../state';
import { useF } from './data';
import { FoundBoxes } from './Found';
import { ZoomDialog } from './ZoomDialog';

export const BigPicture = memo(function BigPicture({ id }: { id: number }) {
  const src = useFileSrc();
  const img = useF(id, (f) => f.img);
  const job = useFrameJob(id);
  const [zoomed, setZoomed] = useState(false);
  return (
    <>
      <PictureStage
        image={img ? src(img) : undefined}
        alt="Frame picture"
        busy={job && <JobProgress uid={job.uid} says={saysJob(job)} />}
        corner={img && <IconButton icon="zoom" look="over" label="Look closer" tip="Look closer at the picture of this frame" onClick={() => setZoomed(true)} data-a="zoomF" />}
      >
        {img ? <FoundBoxes id={id} img={img} /> : <span className="tw:absolute tw:inset-0 tw:grid tw:place-items-center tw:text-dim">No picture yet</span>}
      </PictureStage>
      {zoomed && <ZoomDialog id={id} onClose={() => setZoomed(false)} />}
    </>
  );
});
