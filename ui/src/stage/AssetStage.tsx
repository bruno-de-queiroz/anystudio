/* The camera of the asset editor: a plain studio with one person, for a single picture, a turntable or a grid */
import { memo, useEffect, useMemo, useRef, useState, type Ref } from 'react';
import { ME, studioScene, type Camera, type Layers, type StageFigure, type TurnMode } from '../lib/stage';
import type { Layout } from '../model';
import { stageResources } from './context';
import { StageView, type StageHandle } from './StageView';

/** The person and the camera, as they are kept with the picture that was made from them. */
export interface AssetPose {
  cam: Camera;
  who: StageFigure;
}

export interface AssetStageProps {
  /** Without it: standing, seen from where the studio camera starts. */
  value?: AssetPose;
  onChange: (value: AssetPose) => void;
  layout: Layout;
  /** Of the person, in metres. */
  height: number;
  /** The name of the view that is made: "The face", "The back". */
  view?: string;
  busy?: boolean;
  controlNet?: boolean;
  /** For the camera panel: back, put here, reset. */
  ref?: Ref<StageHandle>;
  onLook?: (look: Camera | null) => void;
}

export const turnOf = (layout: Layout): TurnMode => (layout === 'turntable' ? 'body' : layout === 'grid' ? 'face' : '');

export const AssetStage = memo(function AssetStage({ value, onChange, layout, height, view, busy, controlNet = false, ref, onLook }: AssetStageProps) {
  const faces = layout === 'grid';
  const scene = useMemo(() => studioScene({ height, made: value, view, faces }), [height, value, view, faces]);
  const layers = useMemo<Layers>(() => ({ texture: true, controlNet }), [controlNet]);
  const [resources] = useState(stageResources);
  // what is shown now, so that a move of the person keeps the camera and the other way round
  const shown = useRef<AssetPose>({ cam: scene.camera, who: scene.who[ME]! });
  useEffect(() => void (shown.current = { cam: scene.camera, who: scene.who[ME]! }), [scene]);
  const change = (part: Partial<AssetPose>) => onChange((shown.current = { ...shown.current, ...part }));
  return (
    <StageView
      ref={ref}
      scene={scene}
      layers={layers}
      selected={ME}
      busy={busy}
      turntable={turnOf(layout) || undefined}
      resources={resources}
      className="tw:w-full"
      onFigures={(who) => change({ who: who[ME]! })}
      onCamera={(cam) => change({ cam })}
      onLook={onLook}
    />
  );
});
