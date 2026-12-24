import { memo, useState } from 'react';
import { Button, PictureRow, SectionHeader } from '../../components';
import { formatSize, guess, type Drawing } from '../../model';
import { shallow, useFileSrc, useFilm, useFilmActions, useFrameJob, useOverlayActions } from '../../state';
import { FrameThumb } from '../../stage/FrameThumb';
import { useEditFrame, useF } from './data';
import { DrawBoard } from './DrawBoard';
import { Found } from './Found';
import { INK } from './ink';
import { Marks } from './Marks';
import { useMore } from './more';

const none: Drawing[] = [];

interface Props {
  id: number;
  onCamera?: () => void;
}

export const Drawings = memo(function Drawings({ id, onCamera }: Props) {
  const src = useFileSrc();
  const [open, setOpen] = useState<string | null>(null);
  const img = useF(id, (f) => f.img);
  const list = useF(id, (f) => f.dws, shallow) ?? none;
  const lens = useF(id, (f) => f.cam?.lens);
  const searching = useF(id, (f) => !!f.found?.busy);
  const format = useFilm((s) => (s.project.film as { format?: string }).format);
  const busy = !!useFrameJob(id, 'picture');
  const edit = useEditFrame(id);
  const film = useFilmActions();
  const { toast, fail } = useOverlayActions();
  const more = useMore();
  const [w, h] = formatSize(format);
  const drawing = list.find((d) => d.id === open);

  const start = () => {
    const d = { id: `d${Date.now()}`, img: img!, marks: [] };
    edit((f) => ({ dws: [...(f.dws ?? []), d], dk: d.id }));
    setOpen(d.id);
  };
  const remove = (gone: string) => {
    const change = edit((f) => ({ dws: f.dws!.filter((d) => d.id !== gone) }));
    toast({ text: 'Drawing removed', undo: () => film.undoStep(change?.step) });
  };

  return (
    <div className="tw:mb-14">
      <div className="tw:mb-8 tw:grid tw:gap-8">
        <Button icon="pencil" disabled={!img || busy} onClick={start} data-a="drawOnF">
          Draw on this frame
        </Button>
        {more.extract && (
          <Button icon="scan" disabled={!img || busy || searching} onClick={() => more.extract!(id).catch(fail)} data-a="extractN">
            Extract assets and camera
          </Button>
        )}
      </div>
      {!img && <small className="tw:mb-8 tw:block tw:text-xs tw:text-dim">{more.extract ? 'Both need a picture first.' : 'Drawing needs a picture first.'}</small>}
      {lens && onCamera && (
        <div className="tw:mt-10">
          <SectionHeader title="Camera" />
          <PictureRow label="Change the camera" onOpen={onCamera} open={{ 'data-a': 'utab' }} picture={<FrameThumb id={id} className="tw:absolute tw:inset-0 tw:size-full tw:object-cover" />}>
            <span className="tw:font-mono tw:text-xs">{lens}mm</span>
          </PictureRow>
        </div>
      )}
      <Found id={id} />
      {list.length > 0 && (
        <div className="tw:mt-10">
          <SectionHeader title="Drawings" />
          {list.map((d, k) => (
            <PictureRow
              key={d.id}
              label={`Open drawing ${k + 1}`}
              onOpen={() => setOpen(d.id)}
              open={{ 'data-a': 'drawOpen' }}
              warning={d.img === img ? undefined : 'Drawn on an earlier picture. It is not sent to the video model.'}
              remove={{ label: `Remove drawing ${k + 1}`, onClick: () => remove(d.id), props: { 'data-a': 'drawDel' } }}
              picture={
                <>
                  <img className="tw:absolute tw:inset-0 tw:size-full tw:object-cover" src={src(d.img)} alt="Copy of the frame picture" />
                  <Marks marks={d.marks} aspect={w / h} />
                </>
              }
            >
              {d.marks.map((m) => (
                <span key={m.id} className="tw:py-4">
                  <span className="tw:mr-6 tw:inline-block tw:size-8 tw:rounded-full" style={{ background: INK[m.c] }} />
                  {m.note || `${guess(m)} (add a note)`}
                </span>
              ))}
              {!d.marks.length && <small className="tw:text-xs tw:text-dim">Nothing drawn yet</small>}
            </PictureRow>
          ))}
        </div>
      )}
      {drawing && <DrawBoard id={id} drawing={drawing.id} number={list.indexOf(drawing) + 1} aspect={w / h} onDone={() => setOpen(null)} />}
    </div>
  );
});
