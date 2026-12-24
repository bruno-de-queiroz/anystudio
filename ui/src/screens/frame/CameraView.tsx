/* The camera: the 3D view, its buttons and the floating panel. The view itself comes from outside. */
import { memo, useCallback, useMemo, useState, type ReactNode } from 'react';
import { Button, CameraPanel, IconButton, JobProgress, PictureStage } from '../../components';
import { createStore, saysJob, shallow, useFilm, useFilmActions, useFrameJob, useResolved, useStoreValue } from '../../state';
import { useEditFrame, useF } from './data';
import { FigureControls } from './FigureControls';
import { StageSlotProvider, type StageCommands, type StageReport, type StageSlot } from './stage-slot';

const NOTHING: StageReport = { looking: false, staged: false, ownPlace: false, canUndo: false };

function createView() {
  const store = createStore<StageReport & { commands: StageCommands | null }>({ ...NOTHING, commands: null });
  return {
    store,
    report: (state: StageReport) => void (shallow({ ...store.get(), ...state }, store.get()) || store.set(state)),
    provide: (commands: StageCommands) => {
      store.set({ commands });
      return () => store.set({ commands: null });
    },
  };
}

export const CameraView = memo(function CameraView({ id, stage }: { id: number; stage?: ReactNode }) {
  const [view] = useState(createView);
  const { looking, staged, ownPlace, canUndo, commands } = useStoreValue(view.store, (s) => s, shallow);
  const [net, setNet] = useState(false);
  const [who, setWho] = useState(false);
  const film = useFilmActions();
  const job = useFrameJob(id);
  const busy = !!job;
  const edit = useEditFrame(id);
  const lens = useF(id, (f) => f.cam?.lens ?? 35) ?? 35;
  const bare = useFilm((s) => !!(s.project.film as { bare?: boolean }).bare);
  const has = useF(id, (f) => !!(f.ask ?? '').trim());
  const img = useF(id, (f) => !!f.img);
  const figures = useF(id, (f) => !!f.stage);
  const again = staged ? has : img;

  const slot = useMemo<StageSlot>(
    () => ({ frame: id, busy, controlNet: net, report: view.report, provide: view.provide }),
    [id, busy, net, view],
  );
  const setLens = useCallback(
    (mm: number) => edit((f) => ({ cam: { yaw: 30, pitch: 12, dist: 5.2, ...f.cam, lens: mm }, ...(f.img && { old: true }) })),
    [edit],
  );

  return (
    <div className="tw:@container">
      {/* the view keeps clear of the panel where there is room for both, else the panel stands below */}
      <div className="tw:relative tw:@min-[641px]:min-h-260">
      <PictureStage
        className="tw:w-full tw:@min-[641px]:mx-0! tw:@min-[641px]:w-[calc(100%-276px)]!"
        busy={job && <JobProgress uid={job.uid} says={saysJob(job)} />}
        corner={
          (canUndo || again) && (
            <>
              {canUndo && <IconButton icon="undo" look="over" label="Undo the last change to a figure (Ctrl+Z)" disabled={busy || !commands} onClick={() => commands?.undo()} data-a="dollBack" />}
              {again && (
                <IconButton
                  icon="again"
                  look="over"
                  label={staged ? 'Find other places and poses for everybody' : 'Read the camera and the people from the picture again'}
                  disabled={busy || !commands}
                  onClick={() => commands?.findAgain()}
                  data-a="whereAgain"
                />
              )}
            </>
          )
        }
        flyout={figures ? { icon: 'layers', label: 'Who is in the view', open: who, onToggle: () => setWho((o) => !o), content: <Who id={id} staged={staged} busy={busy} commands={commands} /> } : undefined}
      >
        <StageSlotProvider value={slot}>{stage}</StageSlotProvider>
      </PictureStage>
      <CameraPanel
        lens={lens}
        onLens={setLens}
        busy={busy}
        texture={staged ? { on: !bare, onChange: (on) => film.editFilm({ bare: on ? undefined : true }) } : undefined}
        controlNet={staged ? { on: net, onChange: setNet } : undefined}
        onRegeneratePlace={ownPlace ? () => commands?.regeneratePlace() : undefined}
        looking={looking}
        onBack={() => commands?.back()}
        onPut={() => commands?.put()}
        onReset={() => commands?.reset()}
        data-knobs=""
      >
        {figures ? <FigureControls id={id} busy={busy} commands={commands} /> : undefined}
      </CameraPanel>
      </div>
    </div>
  );
});

/** Who of this frame stands in the view; a press picks or places them. */
function Who({ id, staged, busy, commands }: { id: number; staged: boolean; busy: boolean; commands: StageCommands | null }) {
  const refs = useResolved({ level: 'frame', id });
  const sel = useF(id, (f) => f.stage?.sel);
  const there = useF(id, (f) => Object.keys(f.stage?.who ?? {}), shallow) ?? [];
  const edit = useEditFrame(id);
  const people = refs.filter((r) => r.asset.t === 'Character' || (r.asset.t === 'Prop' && staged));
  if (!people.length) return <small className="tw:text-xs tw:text-dim">Add characters to this frame to place them here.</small>;
  return people.map(({ asset }) => {
    const on = there.includes(asset.id);
    return (
      <Button
        key={asset.id}
        small
        icon={on ? undefined : 'plus'}
        aria-pressed={sel === asset.id}
        className="tw:aria-pressed:border-acc!"
        disabled={busy || (!on && !commands)}
        data-a="stagePick"
        data-k={asset.id}
        onClick={() => (on ? edit((f) => ({ stage: { ...f.stage!, sel: sel === asset.id ? '' : asset.id } })) : commands?.place(asset.id))}
      >
        {asset.n}
      </Button>
    );
  });
}
