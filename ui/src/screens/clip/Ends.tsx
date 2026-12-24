import { Button, IconButton } from '../../components';
import { useFileSrc, useFilmActions, useOverlayActions } from '../../state';
import type { ClipState } from './state';

interface Props {
  frame: number;
  state: ClipState;
  file?: string;
  busy: boolean;
  changeEnd?: (frame: number) => Promise<void>;
  onTransition: () => void;
}

export function Ends({ frame, state: s, file, busy, changeEnd, onTransition }: Props) {
  const src = useFileSrc();
  const film = useFilmActions();
  const { fail, toast } = useOverlayActions();
  const says = s.nextStarts
    ? `Frame ${s.number + 1} starts on it.${file ? '' : ' Generate again to see it.'}`
    : file ? 'The clip reaches it at its last moment.' : 'Not in the clip yet. Make the clip again to end on it.';
  return (
    <div className="tw:mt-2 tw:flex tw:items-center tw:gap-12" data-ends="">
      <img className="tw:w-96 tw:flex-none tw:rounded-md" src={src(s.endImg)} alt="End picture" />
      <span className="tw:flex-1">
        <b className="tw:block">Ends on this picture</b>
        <small className="tw:block tw:text-xs tw:text-dim">{says}</small>
      </span>
      {changeEnd && s.ownEnd && (
        <Button disabled={busy} data-a="nextRe" onClick={() => changeEnd(frame).catch(fail)}>Change</Button>
      )}
      {s.nextStarts ? (
        <Button data-a="trans" onClick={onTransition}>Transition</Button>
      ) : (
        <IconButton
          icon="x"
          label="Remove the end picture"
          data-a="noEnd"
          onClick={() => {
            const change = film.editFrame(frame, { end: undefined });
            toast({ text: 'End picture removed', undo: () => film.undoStep(change?.step) });
          }}
        />
      )}
    </div>
  );
}
