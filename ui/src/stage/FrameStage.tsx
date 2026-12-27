import { memo, useEffect, useMemo, useRef, useState } from 'react';
import type { Camera, Layers, Who } from '../lib/stage';
import { useMake } from '../make';
import { useStageSlot } from '../screens/frame/stage-slot';
import { useFilmStore, useOverlayActions } from '../state';
import type { StageApi } from './context';
import { useBodies, useSolids } from './bodies';
import { dollsFor } from './dolls';
import { figureFields, movedIn, setFrame } from './edits';
import { frameCommands, stepBack, type CommandContext } from './frame-commands';
import { sizeOfRoom, stageFrame } from './scene';
import { StageView, type StageHandle } from './StageView';
import { useArrange } from './useArrange';
import { useFrameScene, useOwnPlace } from './useFrameScene';
import { useStageContext } from './useStageContext';

export const FrameStage = memo(function FrameStage({ api }: { api?: StageApi }) {
  const { frame, busy, controlNet, sizes, report, provide } = useStageSlot();
  return <Frame key={frame} frame={frame} busy={busy} controlNet={controlNet} sizes={sizes} report={report} provide={provide} api={api} />;
});

type Props = ReturnType<typeof useStageSlot> & { api?: StageApi };

const Frame = memo(function Frame({ frame, busy, controlNet, sizes, report, provide, api }: Props) {
  const ctx = useStageContext(api);
  const store = useFilmStore();
  const make = useMake();
  const { toast, fail } = useOverlayActions();
  const view = useRef<StageHandle>(null);
  const [looking, setLooking] = useState(false);
  const { scene, cast, scenario, room, who, placed, selected, bare } = useFrameScene(frame);
  const dolls = useMemo(() => dollsFor(store, frame), [store, frame]);
  useEffect(() => dolls.watch(), [dolls]);
  useBodies(ctx, cast, fail);
  useSolids(ctx, scenario, fail);
  useArrange(ctx, frame, dolls.quietly, { cast, who, placed });

  const context = useMemo<CommandContext>(
    () => ({ ctx, frame, store, dolls, view: () => view.current, paint: make.place, toast, fail }),
    [ctx, frame, store, dolls, make, toast, fail],
  );
  useEffect(() => provide(frameCommands(context)), [provide, context]);

  const ownPlace = useOwnPlace(scene, ctx.resources);
  const layers = useMemo<Layers>(() => ({ texture: !bare, controlNet, sizes }), [bare, controlNet, sizes]);
  const events = useMemo(() => {
    const now = () => stageFrame(ctx.project(), frame)!;
    return {
      onFigures: (figures: Who) => {
        if (now().stage) ctx.film.change('Move figure', (p) => setFrame(p, frame, figureFields(p, frame, movedIn(p, frame, figures))));
      },
      onCamera: (cam: Camera) =>
        ctx.film.change('Move camera', (p) => {
          const f = stageFrame(p, frame)!;
          const figures = f.stage ? figureFields(p, frame, f.stage.who) : {};
          return setFrame(p, frame, { ...figures, cam, ...(f.img && { old: true }) });
        }),
      onSelect: (sel: string) => {
        const stage = now().stage;
        if (stage && stage.sel !== sel) ctx.film.editFrame(frame, { stage: { ...stage, sel } });
      },
      onLook: (look: Camera | null) => setLooking(!!look),
      onError: fail,
    };
  }, [ctx, frame, fail]);

  useEffect(() => report({ looking, staged: !!room, ownPlace, canUndo: dolls.canUndo(), measured: room && sizeOfRoom(room) }));

  return (
    <StageView
      ref={view}
      scene={scene}
      layers={layers}
      selected={selected}
      busy={busy}
      resources={ctx.resources}
      className="tw:w-full"
      {...events}
      onUndo={() => (dolls.canUndo() ? void (busy || stepBack(context)) : false)}
    />
  );
});
