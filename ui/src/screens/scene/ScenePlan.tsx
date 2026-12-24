/* The floor plan of a scene with its map: choosing, moving, turning and sizing the plan, and the cameras on it. */
import { useMemo, useState } from 'react';
import type { DataProps } from '../../components/atoms';
import { ConfirmDialog, SectionHeader } from '../../components/molecules';
import { fileSrc } from '../../api';
import type { Asset } from '../../model';
import type { PlacedPlan, PlanPose } from '../../lib/plan';
import { useFilm, useFilmActions, useFilmStore, useSelectionActions } from '../../state';
import { PlanControls } from './PlanControls';
import { PlanMap } from './PlanMap';
import { PlanPicker } from './PlanPicker';
import { imageRatio, planFor, planOwnerId, sceneMap } from './planGeometry';

const round1 = (v: number) => Math.round(v * 10) / 10;

/** The pictures a floor plan can be: the plans of the film, and the first pictures of places and props. */
const choicesOf = (plans: (string | undefined)[], assets: readonly Asset[]): string[] => {
  const firsts = assets.filter((a) => a.t !== 'Character').map((a) => a.states[0]?.views[0]?.i);
  return [...new Set([...plans, ...firsts])].filter((x): x is string => !!x);
};

export function ScenePlan({ sceneId, ...rest }: { sceneId: number } & DataProps) {
  const film = useFilmActions();
  const store = useFilmStore();
  const filmId = useFilm((s) => s.id ?? '');
  const frames = useFilm((s) => s.project.frames);
  const assets = useFilm((s) => s.project.assets);
  const plan = useFilm((s) => planFor(s.project, sceneId));
  const owner = useFilm((s) => planOwnerId(s.project, sceneId));
  const plans = useFilm((s) => s.project.scenes.map((x) => (x.plan as { i?: string } | undefined)?.i), (a, b) => a.length === b.length && a.every((x, i) => x === b[i]));
  const choices = useMemo(() => choicesOf(plans, assets), [plans, assets]);
  const select = useSelectionActions();

  const [editing, setEditing] = useState(false);
  const [picking, setPicking] = useState(false);
  const [removing, setRemoving] = useState(false);
  const [before, setBefore] = useState<PlacedPlan | undefined>();
  const active = editing && !!plan;
  // while the plan is edited the map keeps the fit of the plan it started from, so that it does not jump
  const fit = editing && before ? before : plan;
  const map = useMemo(() => sceneMap(frames, assets, sceneId, fit), [frames, assets, sceneId, fit]);
  const current = plan;

  // the plan as it is now, read from the store so that a drag or a key sees what came before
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
    // a new plan is as large as the room, in its middle
    film.editScene(sceneId, { plan: { i: file, x: 0.5, y: 1.25, w: round1(Math.min(9, 10.5 / ratio)), a: ratio, r: 0 } });
  };

  return (
    <section className="tw:mb-16" {...rest}>
      <SectionHeader title="Floor plan">
        <span>{active ? 'Move it until it fits the cameras' : frames.length ? 'Choose a camera to open its frame' : ''}</span>
      </SectionHeader>
      <PlanMap
        layout={map.layout}
        frames={map.frames}
        plan={current}
        planSrc={current && fileSrc(filmId, current.i)}
        editing={active}
        onOpenFrame={(id) => select.openFrame(id)}
        onCommit={commit}
        onNudge={(dx, dy) => {
          const p = now();
          if (p && owner !== undefined) write({ x: p.x + dx, y: p.y + dy }, `plan-move:${owner}`);
        }}
        onNudgeEnd={film.endStep}
      />
      <div className="tw:mt-8">
        <PlanControls
          hasPlan={!!current}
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
    </section>
  );
}
