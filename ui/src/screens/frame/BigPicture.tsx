import { memo, useState } from 'react';
import { IconButton, JobProgress, PictureStage, StageSize } from '../../components';
import { saysJob, useFileSrc, useFrameJob } from '../../state';
import { FrameThumb } from '../../stage/FrameThumb';
import { useF } from './data';
import { FoundBoxes } from './Found';
import { FRAME_STAGE } from './stage-size';
import { ZoomDialog } from './ZoomDialog';

export const BigPicture = memo(function BigPicture({ id }: { id: number }) {
  const src = useFileSrc();
  const img = useF(id, (f) => f.img);
  const job = useFrameJob(id, 'picture');
  const [zoomed, setZoomed] = useState(false);
  return (
    <>
      <StageSize most={FRAME_STAGE}>
        <PictureStage
          image={img ? src(img) : undefined}
          alt="Frame picture"
          note={img ? undefined : 'No picture yet. This is the camera view.'}
          busy={job && <JobProgress uid={job.uid} says={saysJob(job)} />}
          corner={img && <IconButton icon="zoom" look="over" label="Look closer" tip="Look closer at the picture of this frame" onClick={() => setZoomed(true)} data-a="zoomF" />}
        >
          {img ? <FoundBoxes id={id} img={img} /> : <FrameThumb id={id} />}
        </PictureStage>
      </StageSize>
      {zoomed && <ZoomDialog id={id} onClose={() => setZoomed(false)} />}
    </>
  );
});
