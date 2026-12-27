import { memo, useCallback, useMemo, useState, type ReactNode } from 'react';
import { Button, CameraStage, IconButton, JobProgress } from '../../components';
import { createStore, saysJob, shallow, useFilm, useFilmActions, useFrameJob, useResolved, useStoreValue } from '../../state';
import { useFrameProps } from '../../stage/useFrameScene';
import { useEditFrame, useF } from './data';
import { FigureControls } from './FigureControls';
import { StageSlotProvider, type StageCommands, type StageReport, type StageSlot } from './stage-slot';
import { FRAME_STAGE } from './stage-size';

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

export const CameraView = memo(function CameraView({ id, stage, children }: { id: number; stage?: ReactNode; children?: ReactNode }) {
  const [view] = useState(createView);
  const { looking, staged, ownPlace, canUndo, measured, commands } = useStoreValue(view.store, (s) => s, shallow);
  const [net, setNet] = useState(false);
  const [sizes, setSizes] = useState(false);
  const [who, setWho] = useState(false);
  const film = useFilmActions();
  const job = useFrameJob(id, 'picture');
  const busy = !!job;
  const edit = useEditFrame(id);
  const lens = useF(id, (f) => f.cam?.lens ?? 35) ?? 35;
  const bare = useFilm((s) => !!(s.project.film as { bare?: boolean }).bare);
  const img = useF(id, (f) => !!f.img);
  const figures = useF(id, (f) => !!f.stage);

  const slot = useMemo<StageSlot>(
    () => ({ frame: id, busy, controlNet: net, sizes, report: view.report, provide: view.provide }),
    [id, busy, net, sizes, view],
  );
  const setLens = useCallback(
    (mm: number) => edit((f) => ({ cam: { yaw: 30, pitch: 12, dist: 5.2, ...f.cam, lens: mm }, ...(f.img && { old: true }) })),
    [edit],
  );

  return (
    <CameraStage
      most={FRAME_STAGE}
      busy={job && <JobProgress uid={job.uid} says={saysJob(job)} />}
      corner={
        <>
          {canUndo && <IconButton icon="undo" look="over" label="Undo the last change to a figure (Ctrl+Z)" disabled={busy || !commands} onClick={() => commands?.undo()} data-a="dollBack" />}
          <IconButton icon="scanPerson" look="over" label="Read the camera and the people from the picture again" disabled={!img || busy || !commands} onClick={() => commands?.readPicture()} data-a="readPicture" />
        </>
      }
      flyout={figures ? { icon: 'layers', label: 'Who is in the view', open: who, onToggle: () => setWho((o) => !o), content: <Who id={id} staged={staged} busy={busy} commands={commands} /> } : undefined}
      panel={{
        lens,
        onLens: setLens,
        busy,
        texture: staged ? { on: !bare, onChange: (on) => film.editFilm({ bare: on ? undefined : true }) } : undefined,
        controlNet: staged ? { on: net, onChange: setNet } : undefined,
        sizes: staged ? { on: sizes, onChange: setSizes, says: measured } : undefined,
        onRegeneratePlace: ownPlace ? () => commands?.regeneratePlace() : undefined,
        onMeasure: staged ? () => commands?.measurePlace() : undefined,
        looking,
        onBack: () => commands?.back(),
        onPut: () => commands?.put(),
        onReset: () => commands?.reset(),
      }}
      controls={figures ? <FigureControls id={id} busy={busy} commands={commands} /> : undefined}
      below={children}
    >
      <StageSlotProvider value={slot}>{stage}</StageSlotProvider>
    </CameraStage>
  );
});

function Who({ id, staged, busy, commands }: { id: number; staged: boolean; busy: boolean; commands: StageCommands | null }) {
  const pins = useFrameProps(id);
  const refs = useResolved({ level: 'frame', id }).filter((r) => !pins.all.some((x) => x.asset.id === r.asset.id));
  const sel = useF(id, (f) => f.stage?.sel);
  const there = useF(id, (f) => Object.keys(f.stage?.who ?? {}), shallow) ?? [];
  const edit = useEditFrame(id);
  const people = [...refs.filter((r) => r.asset.t === 'Character' || (r.asset.t === 'Prop' && staged)), ...pins.all];
  if (!people.length) return <small className="tw:text-xs tw:text-dim">Add characters to this frame to place them here.</small>;
  return people.map(({ asset }) => {
    const on = there.includes(asset.id) || !!pins.who[asset.id];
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
