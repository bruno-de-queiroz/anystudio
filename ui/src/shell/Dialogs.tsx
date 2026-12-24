import { memo, useState } from 'react';
import { viewUrl } from '../api';
import { buttonClass, ConfirmDialog, Dialog } from '../components';
import { LibraryScreen } from '../screens/library';
import { useFilm, useOverlay, useOverlayActions, type Dialog as Open } from '../state';
import { asClips, filmKey } from '../make/clips';
import type { Choose as ChooseProps } from '../make/more';
import { Choose } from './Choose';
import { Films } from './Films';
import { lastFilm } from './Header';

export interface Confirm {
  title: string;
  action: string;
  cancel?: string;
  danger?: boolean;
  lines?: string[];
  run: () => unknown;
}

function Question({ question, onClose }: { question: Confirm; onClose: () => void }) {
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  async function yes() {
    if (busy) return;
    setBusy(true);
    try {
      await question.run();
      onClose();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      setBusy(false);
    }
  }
  return (
    <ConfirmDialog open title={question.title} action={question.action} cancel={question.cancel} danger={question.danger} onConfirm={yes} onCancel={onClose} error={error} data-dialog="confirm">
      {question.lines?.map((line) => <p key={line}>{line}</p>)}
    </ConfirmDialog>
  );
}

function Watch({ onClose }: { onClose: () => void }) {
  const last = useFilm(lastFilm);
  const stale = useFilm((s) => !!lastFilm(s) && lastFilm(s)!.key !== filmKey(asClips(s.project)));
  if (!last) return null;
  return (
    <Dialog open onClose={onClose} label="Watch film" size="big" data-dialog="watch">
      <video controls autoPlay src={viewUrl(last)} className="tw:max-h-[76vh] tw:w-full" />
      <div className="tw:mt-12 tw:flex tw:items-center tw:gap-8">
        <span className="tw:text-dim">
          {last.q}, {Math.round(last.seconds)} seconds{stale && '. The storyboard has changed since.'}
        </span>
        <span className="tw:flex-1" />
        <a href={viewUrl(last)} download>
          Save a copy
        </a>
        <button type="button" className={buttonClass()} onClick={onClose} data-a="close">
          Close
        </button>
      </div>
    </Dialog>
  );
}

const Shown = memo(({ dialog }: { dialog: Open }) => {
  const { close } = useOverlayActions();
  const onClose = () => close(dialog.id);
  switch (dialog.kind) {
    case 'films':
      return <Films onClose={onClose} />;
    case 'confirm':
      return <Question question={dialog.props as Confirm} onClose={onClose} />;
    case 'watch':
      return <Watch onClose={onClose} />;
    case 'choose':
      return <Choose {...(dialog.props as ChooseProps)} onClose={onClose} />;
    case 'library':
      return (
        <Dialog open onClose={onClose} label="Assets" size="full" data-dialog="library">
          <LibraryScreen onClose={onClose} />
        </Dialog>
      );
    default:
      return null;
  }
});

export function Dialogs() {
  const dialogs = useOverlay((s) => s.dialogs);
  return dialogs.map((d) => <Shown key={d.id} dialog={d} />);
}
