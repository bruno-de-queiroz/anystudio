import { memo } from 'react';
import { Button, IconButton } from '../../components';
import { formatSize } from '../../model';
import { shallow, useFileSrc, useFilm, useFilmActions, useFrameJob, useOverlayActions } from '../../state';
import { FrameThumb } from '../../stage/FrameThumb';
import { useEditFrame, useF, type Drawing } from './data';
import { DrawBoard } from './DrawBoard';
import { Found } from './Found';
import { guess, INK, says } from './ink';
import { Marks } from './Marks';
import { useMore } from './more';

const none: Drawing[] = [];

interface Props {
  id: number;
  open: string | null;
  onOpen: (drawing: string | null) => void;
  onCamera?: () => void;
}

export const Drawings = memo(function Drawings({ id, open, onOpen, onCamera }: Props) {
  const src = useFileSrc();
  const img = useF(id, (f) => f.img);
  const list = useF(id, (f) => f.dws, shallow) ?? none;
  const lens = useF(id, (f) => f.cam?.lens);
  const searching = useF(id, (f) => !!f.found?.busy);
  const format = useFilm((s) => (s.project.film as { format?: string }).format);
  const busy = !!useFrameJob(id);
  const edit = useEditFrame(id);
  const film = useFilmActions();
  const { toast, fail } = useOverlayActions();
  const more = useMore();
  const [w, h] = formatSize(format);
  const drawing = list.find((d) => d.id === open);

  if (drawing) return <DrawBoard id={id} drawing={drawing.id} number={list.indexOf(drawing) + 1} aspect={w / h} onDone={() => onOpen(null)} />;

  const start = () => {
    const d = { id: `d${Date.now()}`, img: img!, marks: [] };
    edit((f) => ({ dws: [...(f.dws ?? []), d], dk: d.id }));
    onOpen(d.id);
  };
  const remove = (gone: string) => {
    const change = edit((f) => {
      const dws = f.dws!.filter((d) => d.id !== gone);
      return { dws, says: says(dws) };
    });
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
        <div className="tw:my-12 tw:flex tw:items-center tw:gap-12">
          <span className="tw:text-sm tw:text-dim">Camera</span>
          <span className="tw:flex-1 tw:font-mono tw:text-xs">{lens}mm</span>
          <button
            type="button"
            className="tw:block tw:w-1/2 tw:cursor-pointer tw:overflow-hidden tw:rounded-md tw:border-0 tw:bg-picture tw:p-0 tw:hover:brightness-125"
            aria-label="Change the camera"
            title="Change the camera"
            onClick={onCamera}
            data-a="utab"
          >
            <FrameThumb id={id} className="tw:block tw:h-auto tw:w-full" />
          </button>
        </div>
      )}
      <Found id={id} />
      {list.length > 0 && (
        <div className="tw:mt-10">
          <span className="tw:text-sm tw:text-dim">Drawings</span>
          {list.map((d, k) => (
            <div key={d.id} className="tw:mt-6 tw:grid tw:grid-cols-[minmax(110px,42%)_minmax(0,1fr)] tw:items-start tw:gap-12">
              <div className="tw:relative">
                <button type="button" className="tw:relative tw:block tw:aspect-(--ar,1.75) tw:w-full tw:cursor-pointer tw:overflow-hidden tw:rounded-md tw:border-0 tw:bg-picture tw:p-0" aria-label={`Open drawing ${k + 1}`} title={`Open drawing ${k + 1}`} onClick={() => onOpen(d.id)} data-a="drawOpen">
                  <img className="tw:absolute tw:inset-0 tw:size-full tw:object-cover" src={src(d.img)} alt="Copy of the frame picture" />
                  <Marks marks={d.marks} aspect={w / h} />
                </button>
                <IconButton icon="x" look="over" label={`Remove drawing ${k + 1}`} tip="Remove" className="tw:absolute tw:top-3 tw:right-3" onClick={() => remove(d.id)} data-a="drawDel" />
              </div>
              <div className="tw:grid tw:gap-2 tw:text-sm">
                {d.marks.map((m) => (
                  <Button key={m.id} variant="bare" className="tw:text-left! tw:text-ink!" onClick={() => onOpen(d.id)}>
                    <span className="tw:mr-6 tw:inline-block tw:size-8 tw:rounded-full" style={{ background: INK[m.c] }} />
                    {m.note || `${guess(m)} (add a note)`}
                  </Button>
                ))}
                {!d.marks.length && <small className="tw:text-xs tw:text-dim">Nothing drawn yet</small>}
                {d.img !== img && <small className="tw:text-xs tw:text-dim">Drawn on an earlier picture</small>}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
});
