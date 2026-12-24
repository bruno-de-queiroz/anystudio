/** The page: header, timeline, the sheet under it, and what lies on top. */
import { useCallback, useState } from 'react';
import { Button, cx, Dialog, ProgressBar } from '../components';
import { useGo } from '../routes';
import { AssetScreen } from '../screens/asset';
import { TimelineScreen } from '../screens/timeline';
import { useFilm, useOverlayActions, useSelection } from '../state';
import { Dialogs } from './Dialogs';
import { Header } from './Header';
import { Messages } from './Messages';
import { Panel } from './Panel';
import { Place } from './Place';
import { useShellActions, useShellState } from './ShellProvider';
import { useFilmLook } from './useFilmLook';
import { useRouteSelection } from './useRouteSelection';
import { useUndoKeys } from './useUndoKeys';

/** The asset lies over the frame or scene it was opened from. */
function AssetOverlay() {
  const asset = useSelection((s) => s.asset);
  const state = useSelection((s) => s.state);
  const scene = useSelection((s) => s.scene);
  const frame = useSelection((s) => s.frame);
  const go = useGo();
  if (asset === undefined) return null;
  const close = () => (frame !== undefined ? go.frame(frame) : scene !== undefined ? go.scene(scene) : go.film());
  return (
    <Dialog open onClose={close} label="Asset" size="full" data-dialog="asset">
      <Place of={asset}>
        <AssetScreen asset={asset} state={state} onClose={close} />
      </Place>
    </Dialog>
  );
}

/** Loading, or why there is no film. */
function NoFilm() {
  const loading = useShellState((s) => s.loading);
  const error = useShellState((s) => s.error);
  const { start } = useShellActions();
  const { open } = useOverlayActions();
  return (
    <div className="tw:m-auto tw:flex tw:w-[min(560px,90vw)] tw:flex-col tw:items-center tw:gap-12 tw:text-center">
      {loading ? (
        <ProgressBar says="Loading" progress={0} over={false} />
      ) : (
        <>
          {error && (
            <p className="tw:text-bad" role="alert">
              {error}
            </p>
          )}
          <span className="tw:flex tw:gap-8">
            {error && <Button onClick={() => void start()}>Try again</Button>}
            <Button onClick={() => open('films')}>Films</Button>
          </span>
        </>
      )}
    </div>
  );
}

export function Layout() {
  const open = useFilm((s) => s.id !== null);
  const [full, setFull] = useState(false);
  const toggle = useCallback(() => setFull((f) => !f), []);
  useRouteSelection();
  useUndoKeys();
  useFilmLook();
  return (
    <>
      <Header />
      <main className="tw:flex tw:min-h-0 tw:flex-1 tw:flex-col">
        {open ? (
          <>
            <div className={cx('tw:min-h-0 tw:flex-1 tw:overflow-auto tw:p-16', full && 'tw:hidden')} data-column="timeline">
              <Place of="timeline">
                <TimelineScreen />
              </Place>
            </div>
            <Panel full={full} onFull={toggle} />
          </>
        ) : (
          <NoFilm />
        )}
      </main>
      <AssetOverlay />
      <Dialogs />
      <Messages />
    </>
  );
}
