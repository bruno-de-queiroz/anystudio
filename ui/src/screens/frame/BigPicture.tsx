import { memo, useState } from 'react';
import { ConfirmDialog, IconButton, JobProgress, PictureStage } from '../../components';
import { removeFrame } from '../../model';
import { saysJob, useFileSrc, useFilmActions, useFilmStore, useFrameJob, useOverlayActions, useSelectionActions } from '../../state';
import { FrameThumb } from '../../stage/FrameThumb';
import { frameOf, useF } from './data';
import { FoundBoxes } from './Found';
import { ZoomDialog } from './ZoomDialog';

export const BigPicture = memo(function BigPicture({ id }: { id: number }) {
  const src = useFileSrc();
  const img = useF(id, (f) => f.img);
  const job = useFrameJob(id);
  const [ask, setAsk] = useState<'zoom' | 'del' | null>(null);
  const film = useFilmActions();
  const store = useFilmStore();
  const { toast } = useOverlayActions();
  const { openScene } = useSelectionActions();
  const number = () => store.get().project.frames.findIndex((f) => f.id === id) + 1;

  const remove = () => {
    const n = number();
    const scene = frameOf(store.get().project, id)!.sc;
    setAsk(null);
    openScene(scene);
    const { step } = film.change('Delete frame', (p) => removeFrame(p, id));
    toast({ text: `Frame ${n} deleted`, undo: () => film.undoStep(step) });
  };

  return (
    <>
      <PictureStage
        image={img ? src(img) : undefined}
        alt="Frame picture"
        className="tw:w-full tw:min-[901px]:w-[min(100%,max(calc(130px*var(--ar,1.75)),calc((100cqh_-_273px)*var(--ar,1.75))))]"
        note={img ? undefined : 'No picture yet. This is the camera view.'}
        busy={job && <JobProgress uid={job.uid} says={saysJob(job)} />}
        corner={
          <>
            {img && <IconButton icon="zoom" look="over" label="Look closer" tip="Look closer at the picture of this frame" onClick={() => setAsk('zoom')} data-a="zoomF" />}
            <IconButton icon="trash" look="over" label="Delete frame" onClick={() => setAsk('del')} data-a="del" />
          </>
        }
      >
        {img ? <FoundBoxes id={id} img={img} /> : <FrameThumb id={id} />}
      </PictureStage>
      {ask === 'zoom' && <ZoomDialog id={id} onClose={() => setAsk(null)} />}
      <ConfirmDialog open={ask === 'del'} title={`Delete frame ${ask === 'del' ? number() : ''}?`} action="Delete frame" danger onConfirm={remove} onCancel={() => setAsk(null)} />
    </>
  );
});
