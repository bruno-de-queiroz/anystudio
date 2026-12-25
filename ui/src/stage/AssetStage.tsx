import { memo, useEffect, useMemo, useRef, useState, type Ref } from 'react';
import { ME, studioScene, type Camera, type Layers, type StageFigure, type TurnMode } from '../lib/stage';
import type { Joints } from '../lib/poses';
import type { Layout } from '../model';
import { stageResources } from './context';
import { StageView, type StageHandle } from './StageView';

export interface AssetPose {
  cam: Camera;
  who: StageFigure;
}

export interface AssetStageProps {
  value?: AssetPose;
  onChange: (value: AssetPose) => void;
  layout: Layout;
  height: number;
  view?: string;
  body?: { url: string; j: Joints };
  busy?: boolean;
  controlNet?: boolean;
  ref?: Ref<StageHandle>;
  onLook?: (look: Camera | null) => void;
  onUndo?: () => void | boolean;
}

const unfitted = ({ b: _, ...figure }: StageFigure): StageFigure => figure;

export const turnOf = (layout: Layout): TurnMode => (layout === 'turntable' ? 'body' : layout === 'grid' ? 'face' : '');

export const AssetStage = memo(function AssetStage({ value, onChange, layout, height, view, body, busy, controlNet = false, ref, onLook, onUndo }: AssetStageProps) {
  const faces = layout === 'grid';
  const scene = useMemo(() => studioScene({ height, made: value, view, faces, body }), [height, value, view, faces, body]);
  const layers = useMemo<Layers>(() => ({ texture: true, controlNet }), [controlNet]);
  const [resources] = useState(stageResources);
  const shown = useRef<AssetPose>({ cam: scene.camera, who: unfitted(scene.who[ME]!) });
  useEffect(() => void (shown.current = { cam: scene.camera, who: unfitted(scene.who[ME]!) }), [scene]);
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
      onUndo={onUndo}
    />
  );
});
