/**
 * The table "What the app shows" of the picture node, as data (docs/PICTURE.md in the node's branch), and the row of the
 * clip node (docs/CLIP.md). The nodes know nothing about characters or frames: which knobs make sense is said here.
 */
export type KnobType = 'Character' | 'Prop' | 'Background' | 'Frame' | 'Clip';

export const LAYOUTS = ['single', 'grid', 'turntable'] as const;
export type Layout = (typeof LAYOUTS)[number];

/** turntable: only while that layout is chosen. */
type Shown = boolean | 'turntable';

const row = (Character: Shown, Prop: Shown, Background: Shown, Frame: Shown, Clip: Shown): Record<KnobType, Shown> => ({
  Character,
  Prop,
  Background,
  Frame,
  Clip,
});

export const KNOBS = {
  //                  Character    Prop   Background  Frame  Clip
  model: row(true, true, true, true, true),
  size: row(true, true, true, true, true),
  seed: row(true, true, true, true, true),
  references: row(true, true, true, true, true),
  loras: row(true, true, true, true, true),
  /** ControlNet strength. */
  control: row('turntable', false, false, true, false),
  lifelike: row(true, true, true, false, false),
  /** Single, Grid, Turntable. */
  layout: row(true, true, false, false, false),
  /** Face refining. */
  faces: row(true, false, false, true, true),
  camera: row(true, true, true, true, false),
  /** Figures that the ControlNet follows. */
  figures: row('turntable', false, false, true, false),
};

/** How strong a LoRA or the ControlNet can be. */
export const STRENGTH = { min: 0, max: 2, step: 0.05 };

/** Why a model or a layout is greyed out. */
export const NO_FIGURES = 'It cannot follow the figures';

export type Knob = keyof typeof KNOBS;
export type Knobs = Record<Knob, boolean>;

export function knobsFor(type: KnobType, layout: Layout = 'single'): Knobs {
  const on = (s: Shown) => (s === 'turntable' ? layout === 'turntable' : s);
  return Object.fromEntries(Object.entries(KNOBS).map(([knob, types]) => [knob, on(types[type])])) as Knobs;
}
