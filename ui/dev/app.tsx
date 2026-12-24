/** A dev page: ?screen=asset|library&asset=mara. No server, no router. */
import { createRoot } from 'react-dom/client';
import { useEffect, useState } from 'react';
import { Dialog, Toaster, toaster } from '../src/components';
import { AssetScreen } from '../src/screens/asset';
import { LibraryScreen } from '../src/screens/library';
import { useFilm, useFilmActions, useOverlay, useOverlayActions, useSelection, useSelectionActions } from '../src/state';
import { MadeUp } from './made-up';
import './dev.css';

const query = new URLSearchParams(location.search);

function Messages() {
  const toast = useOverlay((s) => s.toast);
  const { undoToast } = useOverlayActions();
  useEffect(() => {
    if (toast) toaster(toast.text, { action: toast.undo && { label: 'Undo', onAction: undoToast } });
  }, [toast, undoToast]);
  return <Toaster />;
}

function Page() {
  const film = useFilmActions();
  const open = useFilm((s) => s.id !== null);
  const selection = useSelectionActions();
  const state = useSelection((s) => s.state);
  const [ready, setReady] = useState(false);
  useEffect(() => void film.open('one').then(() => setReady(true)), [film]);
  if (!open || !ready) return null;
  const close = () => selection.closeAsset();
  return (
    <Dialog open onClose={close} label="Screen" size="full">
      {query.get('screen') === 'library' ? <LibraryScreen onClose={close} /> : <AssetScreen asset={query.get('asset') ?? 'mara'} state={state} onClose={close} />}
    </Dialog>
  );
}

createRoot(document.getElementById('dev')!).render(
  <MadeUp>
    <Page />
    <Messages />
  </MadeUp>,
);
