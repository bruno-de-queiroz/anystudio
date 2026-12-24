import { useForm } from '@tanstack/react-form';
import type { ReactNode } from 'react';
import { Button, cx, IconButton, Popover, ProgressBar, Select, type DataProps } from '../atoms';
import { CheckField, LoraList, MegapixelSelect, ModelSelect, SeedField, StrengthField, type LoraLine } from '../molecules';
import { knobsFor, LAYOUTS, NO_FIGURES, type KnobType, type Layout } from '../../model/knobs';
import type { LoraSetting } from '../../model/schema';
import { newSeed } from '../../model/seed';

export interface GenerateModel {
  id: string;
  name: string;
  /** It can follow the figures with a ControlNet. */
  poses?: boolean;
}

export interface GenerateValues {
  model: string;
  mp: number;
  seed: number;
  layout: Layout;
  lifelike: boolean;
  faces: boolean;
  /** ControlNet strength, 0 to 2. */
  control: number;
  /** Each model keeps its own list. */
  loras: Record<string, LoraSetting[]>;
}

export interface GeneratePanelProps extends DataProps {
  type: KnobType;
  models: GenerateModel[];
  /** The picture's size at one megapixel. */
  size: [number, number];
  /** What it starts with. Give the panel a new key for another frame or asset. */
  values: GenerateValues;
  onChange?: (values: GenerateValues) => void;
  onGenerate: (values: GenerateValues) => void;
  /** "Generate picture". */
  label: string;
  disabled?: boolean;
  /** A short line under the row. */
  hint?: string;
  busy?: { says: string; progress: number };
  /** Figures stand in the picture: only models that follow them can paint it. */
  figures?: boolean;
  /** What is known about the LoRA files, by name. */
  loraInfo?: Record<string, Pick<LoraLine, 'label' | 'role' | 'own' | 'gone'>>;
  loraChoices?: string[];
  seedTip?: string;
  /** A switch that only this screen has, before the button. */
  extra?: ReactNode;
  quality?: { value: string; options: { value: string; label: string }[]; onChange: (value: string) => void };
  inline?: boolean;
  action?: string;
  again?: boolean;
}

const LAYOUT_NAMES: Record<Layout, string> = { single: 'Single', grid: 'Grid', turntable: 'Turntable' };

/** The one place to make a picture or a clip: its settings, the button and the progress, in one row. */
export function GeneratePanel(p: GeneratePanelProps) {
  const { type, models, size, values, onChange, onGenerate, label, disabled, hint, busy, figures, loraInfo = {}, loraChoices = [], seedTip, extra, quality, inline, action = 'gen', again, ...rest } = p;
  const form = useForm({
    defaultValues: values,
    onSubmit: ({ value }) => onGenerate(value),
  });
  // the form's own listener only hears fields, and these are set without one
  const set = <K extends keyof GenerateValues & string>(key: K, value: GenerateValues[K]) => {
    form.setFieldValue(key, value as never);
    onChange?.(form.state.values);
  };
  const posed = models.filter((m) => m.poses).map((m) => m.id);

  return (
    <form
      className={cx(
        'tw:flex tw:flex-col tw:items-center tw:gap-6 tw:text-center',
        !inline && 'tw:sticky tw:-bottom-14 tw:z-2 tw:-mx-16 tw:mt-auto tw:-mb-14 tw:border-t tw:border-line tw:bg-bg tw:px-16 tw:pt-10 tw:pb-12',
      )}
      onSubmit={(e) => {
        e.preventDefault();
        e.stopPropagation();
        void form.handleSubmit();
      }}
      {...rest}
    >
      <form.Subscribe selector={(s) => s.values}>
        {(v) => {
          const knobs = knobsFor(type, v.layout);
          const model = models.find((m) => m.id === v.model);
          const noPoses = model?.poses ? undefined : NO_FIGURES;
          // only what needs the figures narrows the choice of models
          const needs = knobs.figures && (figures || v.layout === 'turntable');
          const loras = v.loras[v.model] ?? [];
          const setLoras = (next: LoraSetting[]) => set('loras', { ...v.loras, [v.model]: next });
          return (
            <div className="tw:flex tw:w-full tw:flex-wrap tw:items-center tw:justify-center tw:gap-x-10 tw:gap-y-8">
              <ModelSelect
                models={models}
                value={v.model}
                only={needs ? posed : undefined}
                onChange={(id) => set('model', id)}
                className="tw:w-auto! tw:flex-[1_1_auto]"
              />
              {quality ? (
                <Select
                  aria-label="Quality"
                  className="tw:w-auto! tw:flex-[1_1_auto]"
                  data-q=""
                  value={quality.value}
                  onChange={quality.onChange}
                  options={quality.options}
                />
              ) : (
                <MegapixelSelect
                  model={v.model}
                  size={size}
                  value={v.mp}
                  onChange={(mp) => set('mp', mp)}
                  className="tw:w-auto! tw:flex-[1_1_auto]"
                  data-mp=""
                />
              )}
              <SeedField
                value={v.seed}
                tip={seedTip ?? 'The same number with the same text and pictures makes the same picture again'}
                onChange={(seed) => set('seed', seed)}
                onRoll={() => set('seed', newSeed())}
                data-seed=""
              />
              {knobs.layout && (
                <Select
                  aria-label="Layout"
                  className="tw:w-auto! tw:flex-none"
                  data-layout=""
                  value={v.layout}
                  onChange={(l) => set('layout', l as Layout)}
                  options={LAYOUTS.map((l) => {
                    // a turntable of a character is painted over figures
                    const off = l === 'turntable' && knobsFor(type, l).figures && !model?.poses;
                    return { value: l, label: LAYOUT_NAMES[l], disabled: off, title: off ? NO_FIGURES : undefined };
                  })}
                />
              )}
              {knobs.lifelike && (
                <CheckField
                  look="button"
                  label="Lifelike"
                  title={type === 'Prop' ? 'Scratches, worn edges and dust' : 'Loose hairs, pores and small marks'}
                  checked={v.lifelike}
                  onChange={(on) => set('lifelike', on)}
                  data-creal=""
                />
              )}
              {knobs.faces && (
                <CheckField
                  look="button"
                  label="Enhance faces"
                  title="Paints small faces again after the picture is made, about 4 seconds for each."
                  checked={v.faces}
                  onChange={(on) => set('faces', on)}
                  data-faces=""
                />
              )}
              {knobs.loras && (
                <Popover
                  label="Advanced"
                  side="top"
                  align="end"
                  className="tw:grid tw:w-[min(460px,92vw)] tw:gap-12"
                  data-advanced-panel=""
                  trigger={<IconButton icon="layers" label="Advanced" data-advanced="" />}
                >
                  {knobs.control && (
                    <StrengthField value={v.control} onChange={(c) => set('control', c)} reason={noPoses} data-control="" />
                  )}
                  <LoraList
                    loras={loras.map((l) => ({ ...loraInfo[l.name], ...l }))}
                    choices={loraChoices}
                    makes={type === 'Clip' ? 'clip' : 'picture'}
                    onChange={(name, change) => setLoras(loras.map((l) => (l.name === name ? { ...l, ...change } : l)))}
                    onAdd={(name) => setLoras([...loras, { name, on: true, strength: 1 }])}
                    onRemove={(name) => setLoras(loras.filter((l) => l.name !== name))}
                  />
                </Popover>
              )}
              {extra}
              <Button type="submit" variant={again ? undefined : 'go'} icon={again ? 'again' : 'spark'} className="tw:flex-none tw:whitespace-nowrap" disabled={disabled || !!busy} data-a={action}>
                {label}
              </Button>
            </div>
          );
        }}
      </form.Subscribe>
      {busy && <ProgressBar says={busy.says} progress={busy.progress} over={false} />}
      {hint && <small className="tw:text-xs tw:text-dim">{hint}</small>}
    </form>
  );
}
