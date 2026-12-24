import { steadyCurve } from './curve';
import type { Curve } from './types';

/* the presets as the buttons show them, in their order. Values are curve points: x along the scene, y in doublings */
export const FLOW_PRESET_NAMES = ['Steady', 'Build up', 'Calm down', 'Peak', 'Pause'] as const;
export type FlowPresetName = (typeof FLOW_PRESET_NAMES)[number];

const PRESETS: Record<FlowPresetName, () => Curve> = {
  Steady: steadyCurve,
  'Build up': () => [
    { x: 0, y: -1, b: [0.5, 0] },
    { x: 1, y: 1, a: [-0.3, 0] },
  ],
  'Calm down': () => [
    { x: 0, y: 1, b: [0.3, 0] },
    { x: 1, y: -1, a: [-0.5, 0] },
  ],
  Peak: () => [
    { x: 0, y: -0.8, b: [0.25, 0] },
    { x: 0.5, y: 1.2, a: [-0.2, 0], b: [0.2, 0] },
    { x: 1, y: -0.8, a: [-0.25, 0] },
  ],
  Pause: () => [
    { x: 0, y: 0.5, b: [0.25, 0] },
    { x: 0.5, y: -1.2, a: [-0.2, 0], b: [0.2, 0] },
    { x: 1, y: 0.5, a: [-0.25, 0] },
  ],
};

/* a fresh copy of a preset, so the caller can edit it */
export const presetCurve = (name: FlowPresetName): Curve => PRESETS[name]();
