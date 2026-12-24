/* The camera tab of a frame: the 3D view, connected to the film. Every gesture is one step back */
import { memo, useEffect, useMemo, useRef, useState } from 'react';
import type { Camera, Layers, Who } from '../lib/stage';
import { useMake } from '../make';
import { useStageSlot } from '../screens/frame/stage-slot';
import { useFilmStore, useOverlayActions } from '../state';
import type { StageApi } from './context';
import { dollsFor } from './dolls';
import { figureFields, setFrame } from './edits';
import { frameCommands, stepBack, type CommandContext } from './frame-commands';
import { stageFrame } from './scene';
import { StageView, type StageHandle } from './StageView';
import { useArrange } from './useArrange';
import { useFrameScene, useOwnPlace } from './useFrameScene';
import { useStageContext } from './useStageContext';

/** `api`: the server, or a fake one in tests and on the dev page. */
export const FrameStage = memo(function FrameStage({ api }: { api?: StageApi }) {
  const { frame, busy, controlNet, report, provide } = useStageSlot();
  return <Frame key={frame} frame={frame} busy={busy} controlNet={controlNet} report={report} provide={provide} api={api} />;
});

type Props = ReturnType<typeof useStageSlot> & { api?: StageApi };

const Frame = memo(function Frame({ frame, busy, controlNet, report, provide, api }: Props) {
  const ctx = useStageContext(api);
  const store = useFilmStore();
  const make = useMake();
  const { toast, fail } = useOverlayActions();
  const view = useRef<StageHandle>(null);
  const [looking, setLooking] = useState(false);
  const { scene, cast, room, who, placed, selected, bare } = useFrameScene(frame);
  const dolls = useMemo(() => dollsFor(store, frame), [store, frame]);
  useEffect(() => dolls.watch(), [dolls]);
  useArrange(ctx, frame, dolls.quietly, { cast, who, placed });

  const context = useMemo<CommandContext>(
    () => ({ ctx, frame, store, dolls, view: () => view.current, paint: make.place, toast, fail }),
    [ctx, frame, store, dolls, make, toast, fail],
  );
  useEffect(() => provide(frameCommands(context)), [provide, context]);

  const ownPlace = useOwnPlace(scene, ctx.resources);
  const layers = useMemo<Layers>(() => ({ texture: !bare, controlNet }), [bare, controlNet]);
  const events = useMemo(() => {
    const now = () => stageFrame(ctx.project(), frame)!;
    return {
      onFigures: (figures: Who) => {
        if (now().stage) ctx.film.change('Move figure', (p) => setFrame(p, frame, figureFields(p, frame, figures)));
      },
      onCamera: (cam: Camera) =>
        ctx.film.change('Move camera', (p) => {
          const f = stageFrame(p, frame)!;
          // in a plain room the blocks are what was set in the view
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

  // after every drawing: what can be taken back changes with the figures
  useEffect(() => report({ looking, staged: !!room, ownPlace, canUndo: dolls.canUndo() }));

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
