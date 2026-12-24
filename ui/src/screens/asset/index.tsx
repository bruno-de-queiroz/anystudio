/** The page of an asset and the editor of its views, in a full dialog over the page. */
import { useRouter } from '@tanstack/react-router';
import { memo, useCallback, useState, type ReactNode } from 'react';
import { IconButton, type CameraPanelProps } from '../../components';
import type { Id } from '../../model';
import { useAsset, useFilm, useSelection, useSelectionActions } from '../../state';
import { kindOf } from '../library/tile';
import { AssetFields } from './AssetFields';
import { DeleteAsset } from './DeleteAsset';
import { AssetEditor } from './editor/AssetEditor';
import { KeptIn } from './KeptIn';
import { StateFields } from './StateFields';
import { StateTabs } from './StateTabs';
import { UsedIn } from './UsedIn';
import { Views } from './Views';

export interface AssetScreenProps {
  asset: Id;
  state?: Id;
  onClose: () => void;
  /** Where the page is inside something else: closes that before a frame is opened. */
  onLeave?: () => void;
  /** The 3D view of the editor, and what its camera panel does. */
  stage?: ReactNode;
  camera?: CameraPanelProps;
}

/**
 * Over the page, the address follows what is chosen. Inside the library it must not: the address would open
 * the asset a second time, on top.
 */
function useOpen(asset: Id, onLeave?: () => void) {
  const router = useRouter({ warn: false });
  const over = useSelection((s) => s.asset === asset);
  const selection = useSelectionActions();
  return {
    state: useCallback(
      async (state: Id) => {
        if (router && over) await router.navigate({ to: '/asset/$asset/$state', params: { asset, state } });
      },
      [router, over, asset],
    ),
    frame: useCallback(
      (frame: number) => {
        onLeave?.();
        if (router) void router.navigate({ to: '/frame/$frame', params: { frame } });
        else selection.openFrame(frame);
      },
      [router, selection, onLeave],
    ),
  };
}

const Page = memo(({ asset, state, onClose, onLeave, stage, camera }: AssetScreenProps) => {
  const { state: openState, frame: openFrame } = useOpen(asset, onLeave);
  const n = useAsset(asset)!.n;
  const kind = useFilm((s) => kindOf(s.project.assets.find((a) => a.id === asset)!));
  const first = useFilm((s) => s.project.assets.find((a) => a.id === asset)!.states[0]!.id);
  const [picked, pick] = useState(state);
  const [given, setGiven] = useState(state);
  if (given !== state) {
    setGiven(state);
    pick(state);
  }
  // a state that was deleted or undone gives way to the default
  const chosen = useFilm((s) => (s.project.assets.find((a) => a.id === asset)!.states.some((x) => x.id === picked) ? picked! : first));
  const [editing, edit] = useState<{ view?: Id }>();
  const [working, setWorking] = useState<string>();
  const [deleting, setDeleting] = useState(false);

  const choose = useCallback(
    (id: Id) => {
      pick(id);
      return openState(id);
    },
    [openState],
  );
  const work = useCallback(async (says: string, run: () => Promise<void>) => {
    setWorking(says);
    try {
      await run();
    } finally {
      setWorking(undefined);
    }
  }, []);
  const onEdit = useCallback((view?: Id) => edit({ view }), []);

  if (editing) return <AssetEditor asset={asset} state={chosen} view={editing.view} onBack={() => edit(undefined)} stage={stage} camera={camera} />;

  return (
    <div className="tw:flex tw:min-h-0 tw:flex-1 tw:flex-col tw:p-20" data-place="asset" data-asset={asset} data-state={chosen}>
      <div className="tw:flex tw:items-center tw:gap-10">
        <h2 className="tw:m-0 tw:text-lg">{n}</h2>
        <span className="tw:text-dim">{kind}</span>
        <span className="tw:flex-1" />
        <IconButton icon="trash" label={`Delete ${n}`} onClick={() => setDeleting(true)} data-a="delA" />
        <IconButton icon="x" label="Close" onClick={onClose} data-a="close" />
      </div>
      <StateTabs asset={asset} state={chosen} onChoose={choose} />
      <div className="tw:grid tw:min-h-0 tw:flex-1 tw:grid-rows-[minmax(0,1fr)] tw:grid-cols-[minmax(0,1fr)_minmax(300px,380px)] tw:gap-24 tw:max-[900px]:block tw:max-[900px]:overflow-auto">
        <div className="tw:min-h-0 tw:overflow-auto tw:p-4">
          <Views key={chosen} id={asset} state={chosen} busy={working} onEdit={onEdit} />
        </div>
        <div className="tw:min-h-0 tw:overflow-auto tw:p-4">
          <div className="tw:mb-13 tw:grid tw:gap-13">
            <KeptIn id={asset} />
          </div>
          <AssetFields id={asset} busy={!!working} work={work} />
          <StateFields id={asset} state={chosen} busy={!!working} work={work} />
          <UsedIn asset={asset} onOpen={openFrame} />
        </div>
      </div>
      {deleting && <DeleteAsset id={asset} onClose={() => setDeleting(false)} onDeleted={onClose} />}
    </div>
  );
});

export const AssetScreen = memo((props: AssetScreenProps) => {
  const there = useFilm((s) => s.project.assets.some((a) => a.id === props.asset));
  return there ? <Page key={props.asset} {...props} /> : null;
});
