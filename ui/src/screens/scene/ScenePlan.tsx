import { useMemo, useState, type CSSProperties } from 'react';
import { Dialog, IconButton, type DataProps } from '../../components/atoms';
import { ConfirmDialog, SectionHeader } from '../../components/molecules';
import { PictureStage } from '../../components/organisms';
import { fileSrc } from '../../api';
import type { Asset } from '../../model';
import type { PlacedPlan, PlanPose } from '../../lib/plan';
import { shallow, useFileSrc, useFilm, useFilmActions, useFilmStore, useSelectionActions } from '../../state';
import { PlanControls } from './PlanControls';
import { PlanMap } from './PlanMap';
import { PlanPicker } from './PlanPicker';
import { imageRatio, MAP_SIZE, planFor, planOwnerId, sceneMap } from './planGeometry';

const round1 = (v: number) => Math.round(v * 10) / 10;

const choicesOf = (plans: (string | undefined)[], assets: readonly Asset[]): string[] => {
  const firsts = assets.filter((a) => a.t !== 'Character').map((a) => a.states[0]?.views[0]?.i);
  return [...new Set([...plans, ...firsts])].filter((x): x is string => !!x);
};

function usePlan(sceneId: number, held?: PlacedPlan) {
  const frames = useFilm((s) => s.project.frames);
  const assets = useFilm((s) => s.project.assets);
  const plan = useFilm((s) => planFor(s.project, sceneId));
  const fit = held ?? plan;
  const map = useMemo(() => sceneMap(frames, assets, sceneId, fit), [frames, assets, sceneId, fit]);
  return { assets, plan, map };
}

const still = { editing: false, onCommit: () => undefined, onNudge: () => undefined, onNudgeEnd: () => undefined };

export function ScenePlan({ sceneId, ...rest }: { sceneId: number } & DataProps) {
  const src = useFileSrc();
  const { plan, map } = usePlan(sceneId);
  const { openFrame } = useSelectionActions();
  const [open, setOpen] = useState(false);
  return (
    <section className="tw:mb-18" {...rest}>
      <SectionHeader title="Floor plan" />
      <div className="tw:max-w-280" style={{ '--ar': MAP_SIZE.width / MAP_SIZE.height } as CSSProperties}>
        <PictureStage corner={<IconButton icon="max" look="over" label="Open the floor plan" onClick={() => setOpen(true)} data-a="planBig" />}>
          <PlanMap {...map} {...still} plan={plan} planSrc={plan && src(plan.i)} onOpenFrame={openFrame} />
        </PictureStage>
      </div>
      {open && <PlanDialog sceneId={sceneId} onClose={() => setOpen(false)} />}
    </section>
  );
}

function PlanDialog({ sceneId, onClose }: { sceneId: number; onClose: () => void }) {
  const film = useFilmActions();
  const store = useFilmStore();
  const filmId = useFilm((s) => s.id ?? '');
  const owner = useFilm((s) => planOwnerId(s.project, sceneId));
  const shared = useFilm((s) => {
    const i = planOwnerId(s.project, sceneId);
    return i === undefined ? [] : s.project.scenes.flatMap((x, n) => (x.id !== sceneId && planOwnerId(s.project, x.id) === i ? [n + 1] : []));
  }, shallow);
  const [editing, setEditing] = useState(false);
  const [picking, setPicking] = useState(false);
  const [removing, setRemoving] = useState(false);
  const [before, setBefore] = useState<PlacedPlan | undefined>();
  // while the plan is edited the map keeps the fit of the plan it started from, so that it does not jump
  const { assets, plan: current, map } = usePlan(sceneId, editing ? before : undefined);
  const active = editing && !!current;
  const plans = useFilm((s) => s.project.scenes.map((x) => (x.plan as { i?: string } | undefined)?.i), (a, b) => a.length === b.length && a.every((x, i) => x === b[i]));
  const choices = useMemo(() => choicesOf(plans, assets), [plans, assets]);
  const { openFrame } = useSelectionActions();

  const now = (): PlacedPlan | undefined => store.get().project.scenes.find((s) => s.id === owner)?.plan as PlacedPlan | undefined;
  const write = (change: Partial<PlacedPlan>, merge?: string) => {
    const current = now();
    if (owner === undefined || !current) return;
    film.editScene(owner, { plan: { ...current, ...change } }, merge ? { merge } : undefined);
  };
  const commit = (pose: PlanPose) => write(pose);

  const choose = async (file: string) => {
    setPicking(false);
    const ratio = await imageRatio(fileSrc(filmId, file)).catch(() => undefined);
    if (ratio === undefined) return;
    if (owner !== undefined && now()) return write({ i: file, a: ratio });
    film.editScene(sceneId, { plan: { i: file, x: 0.5, y: 1.25, w: round1(Math.min(9, 10.5 / ratio)), a: ratio, r: 0 } });
  };

  return (
    <Dialog open onClose={onClose} label="Floor plan" size="view">
      <div className="tw:mb-10 tw:flex tw:items-center tw:gap-8">
        <h2 className="tw:m-0 tw:text-lg tw:font-bold">{active ? 'Place the floor plan' : 'Floor plan'}</h2>
        <span className="tw:flex-1" />
        <IconButton icon="x" label="Close" onClick={onClose} data-a="planShut" />
      </div>
      <div className="tw:mx-auto tw:w-full" style={{ maxWidth: `calc((94vh - 230px) * ${MAP_SIZE.width / MAP_SIZE.height})` }}>
      <PlanMap
        {...map}
        plan={current}
        planSrc={current && fileSrc(filmId, current.i)}
        editing={active}
        onOpenFrame={openFrame}
        onCommit={commit}
        onNudge={(dx, dy) => {
          const p = now();
          if (p && owner !== undefined) write({ x: p.x + dx, y: p.y + dy }, `plan-move:${owner}`);
        }}
        onNudgeEnd={film.endStep}
      />
      </div>
      <div className="tw:my-10">
        <PlanControls
          hasPlan={!!current}
          shared={shared}
          editing={active}
          width={round1(current?.w ?? 0)}
          turn={Math.round(current?.r ?? 0)}
          onChoose={() => setPicking(true)}
          onChange={() => setPicking(true)}
          onRemove={() => setRemoving(true)}
          onStartEdit={() => {
            setBefore(current);
            setEditing(true);
          }}
          onDone={() => setEditing(false)}
          onCancel={() => {
            if (before) write(before);
            setEditing(false);
          }}
          onWidth={(w) => write({ w: Math.min(60, Math.max(1, w)) }, `plan-w:${owner}`)}
          onTurn={(r) => write({ r: r % 360 }, `plan-r:${owner}`)}
          onTurn90={() => write({ r: ((current?.r ?? 0) + 90) % 360 })}
          onLeave={film.endStep}
        />
      </div>
      <PlanPicker open={picking} filmId={filmId} choices={choices} current={current?.i} onPick={choose} onClose={() => setPicking(false)} />
      <ConfirmDialog
        open={removing}
        title="Remove the floor plan?"
        action="Remove"
        danger
        onCancel={() => setRemoving(false)}
        onConfirm={() => {
          setRemoving(false);
          if (owner !== undefined) film.editScene(owner, { plan: undefined });
        }}
      >
        <p>The floor plan goes from this scene. Choose it again to bring it back.</p>
      </ConfirmDialog>
    </Dialog>
  );
}
