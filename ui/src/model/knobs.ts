export type KnobType = 'Character' | 'Prop' | 'Background' | 'Frame' | 'Clip';

export const LAYOUTS = ['single', 'grid', 'turntable'] as const;
export type Layout = (typeof LAYOUTS)[number];

type Shown = boolean | Layout;

const row = (Character: Shown, Prop: Shown, Background: Shown, Frame: Shown, Clip: Shown): Record<KnobType, Shown> => ({
  Character,
  Prop,
  Background,
  Frame,
  Clip,
});

export const KNOBS = {
  model: row(true, true, true, true, true),
  size: row(true, true, true, true, true),
  seed: row(true, true, true, true, true),
  references: row(true, true, true, true, true),
  loras: row(true, true, true, true, true),
  control: row('turntable', false, false, true, false),
  lifelike: row(true, true, true, false, false),
  layout: row(true, true, false, false, false),
  faces: row('single', false, false, true, true),
  camera: row(true, true, true, true, false),
  figures: row('turntable', false, false, true, false),
};

export const STRENGTH = { min: 0, max: 2, step: 0.05 };

export const LOOK_STRENGTH = { min: 0, max: 8, step: 0.5 };
export const LOOK_START = 3;

export const NO_FIGURES = 'It cannot follow the figures';

export const FRAMES_ONLY = 'h3image' as const; // it was only tried for frames

/** The model of a film for a picture that is not a frame. */
export const usualModel = (pm: string | undefined): string => (pm && pm !== FRAMES_ONLY ? pm : 'qwen');

export type Knob = keyof typeof KNOBS;
export type Knobs = Record<Knob, boolean>;

export function knobsFor(type: KnobType, layout: Layout = 'single'): Knobs {
  const on = (s: Shown) => (typeof s === 'string' ? layout === s : s);
  return Object.fromEntries(Object.entries(KNOBS).map(([knob, types]) => [knob, on(types[type])])) as Knobs;
}
