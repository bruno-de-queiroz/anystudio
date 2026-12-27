import { useRouter } from '@tanstack/react-router';
import { memo, useCallback, useState } from 'react';
import { IconButton } from '../../components';
import type { Id } from '../../model';
import { makes, useAsset, useFilm, useJobs, useSelection, useSelectionActions } from '../../state';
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
  onLeave?: () => void;
}

interface Stop {
  asset: Id;
  state: Id;
}

interface PageProps extends AssetScreenProps {
  from?: Stop;
  onFrom: () => void;
  onNext: (stop: Stop) => void;
}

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
    asset: useCallback(
      (asset: Id, state?: Id) => {
        if (!router) selection.openAsset(asset, state);
        else void router.navigate(state ? { to: '/asset/$asset/$state', params: { asset, state } } : { to: '/asset/$asset', params: { asset } });
      },
      [router, selection],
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

const Page = memo(({ asset, state, onClose, onLeave, from, onFrom, onNext }: PageProps) => {
  const { state: openState, frame: openFrame, asset: openAsset } = useOpen(asset, onLeave);
  const n = useAsset(asset)!.n;
  const kind = useFilm((s) => kindOf(s.project.assets.find((a) => a.id === asset)!));
  const first = useFilm((s) => s.project.assets.find((a) => a.id === asset)!.states[0]!.id);
  const [picked, pick] = useState(state);
  const [given, setGiven] = useState(state);
  if (given !== state) {
    setGiven(state);
    pick(state);
  }
  const chosen = useFilm((s) => (s.project.assets.find((a) => a.id === asset)!.states.some((x) => x.id === picked) ? picked! : first));
  const [editing, edit] = useState<{ view?: Id; had: number }>();
  const [shown, show] = useState({ state: chosen, at: 0 });
  const [started, setWorking] = useState<string>();
  const making = useJobs((jobs) => jobs.some((j) => makes(j, asset, chosen)));
  const working = started ?? (making ? 'Making the view' : undefined);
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
  const next = useCallback(
    (id: Id) => {
      onNext({ asset, state: chosen });
      openAsset(id);
    },
    [asset, chosen, onNext, openAsset],
  );
  const onView = useCallback((at: number) => show({ state: chosen, at }), [chosen]);
  const count = useFilm((s) => s.project.assets.find((a) => a.id === asset)!.states.find((x) => x.id === chosen)!.views.length);
  const onEdit = useCallback((view?: Id) => edit({ view, had: count }), [count]);
  const onBack = () => {
    if (count > editing!.had) onView(count - 1);
    edit(undefined);
  };

  if (editing) return <AssetEditor asset={asset} state={chosen} view={editing.view} onBack={onBack} />;

  return (
    <div className="tw:flex tw:min-h-0 tw:flex-1 tw:flex-col tw:p-20" data-place="asset" data-asset={asset} data-state={chosen}>
      <div className="tw:flex tw:items-center tw:gap-10">
        {from && (
          <IconButton
            icon="back"
            label="Back"
            onClick={() => {
              onFrom();
              openAsset(from.asset, from.state);
            }}
            data-a="backA"
          />
        )}
        <h2 className="tw:m-0 tw:text-lg">{n}</h2>
        <span className="tw:text-dim">{kind}</span>
        <IconButton icon="trash" label={`Delete ${n}`} onClick={() => setDeleting(true)} data-a="delA" />
        <span className="tw:flex-1" />
        <IconButton icon="x" label="Close" onClick={onClose} data-a="close" />
      </div>
      <div className="tw:grid tw:min-h-0 tw:flex-1 tw:grid-rows-[minmax(0,1fr)] tw:grid-cols-[minmax(300px,380px)_minmax(0,1fr)] tw:gap-24 tw:pt-8 tw:max-[900px]:block tw:max-[900px]:overflow-auto">
        <div className="tw:min-h-0 tw:overflow-auto tw:p-4">
          <div className="tw:mb-13 tw:grid tw:gap-13">
            <KeptIn id={asset} />
          </div>
          <AssetFields id={asset} busy={!!working} work={work}>
            <UsedIn asset={asset} onOpen={openFrame} />
          </AssetFields>
        </div>
        <div className="tw:flex tw:min-h-0 tw:flex-col tw:gap-12 tw:overflow-auto tw:rounded-lg tw:bg-bg tw:px-16 tw:pt-6 tw:pb-16 tw:*:flex-none">
          <StateTabs asset={asset} state={chosen} onChoose={choose} />
          <StateFields id={asset} state={chosen} busy={!!working} work={work}>
            <Views id={asset} state={chosen} busy={working} at={shown.state === chosen ? shown.at : 0} onView={onView} onEdit={onEdit} onAsset={next} />
          </StateFields>
        </div>
      </div>
      {deleting && <DeleteAsset id={asset} onClose={() => setDeleting(false)} onDeleted={onClose} />}
    </div>
  );
});

export const AssetScreen = memo((props: AssetScreenProps) => {
  const there = useFilm((s) => s.project.assets.some((a) => a.id === props.asset));
  const [trail, setTrail] = useState<Stop[]>([]);
  const at = useFilm((s) => trail.map((t) => t.asset !== props.asset && s.project.assets.some((a) => a.id === t.asset)).lastIndexOf(true));
  const onNext = useCallback((stop: Stop) => setTrail((t) => [...t, stop]), []);
  return there ? <Page key={props.asset} {...props} from={trail[at]} onFrom={() => setTrail(trail.slice(0, at))} onNext={onNext} /> : null;
});
