import { describe, expect, test } from 'vitest';
import { KNOBS, knobsFor, type Knob, type KnobType, type Layout } from './knobs';

const shown = (type: KnobType, layout?: Layout) =>
  (Object.keys(KNOBS) as Knob[]).filter((k) => knobsFor(type, layout)[k]);

const ALWAYS: Knob[] = ['model', 'size', 'seed', 'references', 'loras'];

describe('which knobs show', () => {
  test('every picture and clip has model, size, seed, references and LoRAs', () => {
    for (const type of ['Character', 'Prop', 'Background', 'Frame', 'Clip'] as const)
      expect(shown(type)).toEqual(expect.arrayContaining(ALWAYS));
  });

  test.each<[KnobType, Knob[]]>([
    ['Character', ['lifelike', 'layout', 'faces', 'camera']],
    ['Prop', ['lifelike', 'layout', 'camera']],
    ['Background', ['lifelike', 'camera']],
    ['Frame', ['control', 'faces', 'camera', 'figures']],
    ['Clip', ['faces']],
  ])('%s', (type, more) => {
    expect(shown(type).sort()).toEqual([...ALWAYS, ...more].sort());
  });

  test('a turntable of a character brings the ControlNet, one of a prop does not', () => {
    expect(knobsFor('Character', 'turntable')).toMatchObject({ control: true, figures: true });
    expect(knobsFor('Character', 'grid')).toMatchObject({ control: false, figures: false });
    expect(knobsFor('Prop', 'turntable')).toMatchObject({ control: false, figures: false });
  });
});
