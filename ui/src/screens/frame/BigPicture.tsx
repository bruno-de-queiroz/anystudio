import { memo, useState } from 'react';
import { IconButton, JobProgress, PictureStage } from '../../components';
import { saysJob, useFileSrc, useFrameJob } from '../../state';
import { FrameThumb } from '../../stage/FrameThumb';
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
        className="tw:w-full tw:min-[901px]:w-[min(100%,max(calc(130px*var(--ar,1.75)),calc((100cqh_-_273px)*var(--ar,1.75))))]"
        note={img ? undefined : 'No picture yet. This is the camera view.'}
        busy={job && <JobProgress uid={job.uid} says={saysJob(job)} />}
        corner={img && <IconButton icon="zoom" look="over" label="Look closer" tip="Look closer at the picture of this frame" onClick={() => setZoomed(true)} data-a="zoomF" />}
      >
        {img ? <FoundBoxes id={id} img={img} /> : <FrameThumb id={id} />}
      </PictureStage>
      {zoomed && <ZoomDialog id={id} onClose={() => setZoomed(false)} />}
    </>
  );
});
