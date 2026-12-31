import { useForm } from '@tanstack/react-form';
import type { ReactNode } from 'react';
import { Button, cx, IconButton, Popover, ProgressBar, Select, type DataProps } from '../atoms';
import { CheckField, LoraList, MegapixelSelect, ModelSelect, SeedField, StrengthField, type LoraLine } from '../molecules';
import { FRAMES_ONLY, knobsFor, LAYOUTS, NO_FIGURES, type KnobType, type Layout } from '../../model/knobs';
import type { LoraSetting } from '../../model/schema';
import { newSeed } from '../../model/seed';

export interface GenerateModel {
  id: string;
  name: string;
  poses?: boolean;
}

export interface GenerateValues {
  model: string;
  mp: number;
  seed: number;
  random: boolean; // every Generate draws a new seed
  layout: Layout;
  lifelike: boolean;
  faces: boolean;
  control: number;
  loras: Record<string, LoraSetting[]>;
}

export interface GeneratePanelProps extends DataProps {
  type: KnobType;
  models: GenerateModel[];
  size: [number, number];
  values: GenerateValues;
  onChange?: (values: GenerateValues) => void;
  onGenerate: (values: GenerateValues) => void;
  disabled?: boolean;
  hint?: string;
  busy?: { says: string; progress: number };
  only?: string[];
  loraInfo?: Record<string, Pick<LoraLine, 'label' | 'role' | 'own' | 'gone'>>;
  loraChoices?: string[];
  seedTip?: string;
  extra?: ReactNode;
  quality?: { value: string; options: { value: string; label: string }[]; onChange: (value: string) => void };
  paintsOver?: boolean; // the figures are in the picture that Qwen or MiniMax H3 Image paints over: no ControlNet, and the faces in the same pass
  inline?: boolean;
  action?: string;
  again?: boolean;
}

const LAYOUT_NAMES: Record<Layout, string> = { single: 'Single', grid: 'Grid', turntable: 'Turntable' };

const CHOICE = 'tw:w-auto! tw:min-w-max tw:flex-[1_1_150px]';

export function GeneratePanel(p: GeneratePanelProps) {
  const { type, models, size, values, onChange, onGenerate, disabled, hint, busy, only, loraInfo = {}, loraChoices = [], seedTip, extra, quality, paintsOver, inline, action = 'gen', again, ...rest } = p;
  const form = useForm({
    defaultValues: values,
    onSubmit: ({ value }) => {
      if (value.random) set('seed', newSeed());
      onGenerate({ ...form.state.values, model: painter(value) });
    },
  });
  // the form's own listener only hears fields, and these are set without one
  const set = <K extends keyof GenerateValues & string>(key: K, value: GenerateValues[K]) => {
    form.setFieldValue(key, value as never);
    onChange?.(form.state.values);
  };
  const posed = models.filter((m) => m.poses).map((m) => m.id);
  const offered = (layout: Layout) => only ?? (type !== 'Frame' && layout === 'turntable' && knobsFor(type, layout).figures && posed.length ? posed : undefined);
  const painter = ({ model, layout }: GenerateValues) => {
    const can = offered(layout);
    return !can || can.includes(model) ? model : can[0]!;
  };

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
        {(form) => {
          const v = { ...form, model: painter(form) };
          const over = !!paintsOver && ['qwen', FRAMES_ONLY].includes(v.model);
          const shown = knobsFor(type, v.layout);
          const knobs = over ? { ...shown, control: false, faces: false } : shown;
          const model = models.find((m) => m.id === v.model);
          const noPoses = model?.poses ? undefined : NO_FIGURES;
          const loras = v.loras[v.model] ?? [];
          const setLoras = (next: LoraSetting[]) => set('loras', { ...v.loras, [v.model]: next });
          return (
            <div className="tw:flex tw:w-full tw:flex-wrap tw:items-center tw:justify-center tw:gap-x-10 tw:gap-y-8">
              <ModelSelect
                models={models}
                value={v.model}
                only={offered(v.layout)}
                onChange={(id) => set('model', id)}
                className={CHOICE}
              />
              {quality ? (
                <Select
                  aria-label="Quality"
                  className={CHOICE}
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
                  className={CHOICE}
                  data-mp=""
                />
              )}
              {knobs.layout && (
                <Select
                  aria-label="Layout"
                  className={CHOICE}
                  data-layout=""
                  value={v.layout}
                  onChange={(l) => set('layout', l as Layout)}
                  options={LAYOUTS.map((l) => {
                    const off = l === 'turntable' && knobsFor(type, l).figures && !!posed.length && !model?.poses;
                    return { value: l, label: LAYOUT_NAMES[l], disabled: off, title: off ? NO_FIGURES : undefined };
                  })}
                />
              )}
              <SeedField
                value={v.seed}
                tip={seedTip ?? 'The same number with the same text and pictures makes the same picture again'}
                onChange={(seed) => set('seed', seed)}
                random={v.random}
                onRandom={(on) => set('random', on)}
                data-seed=""
              />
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
                    loras={loras.map((l) => ({ ...loraInfo[l.name], ...l })).filter((l) => !over || l.role !== 'speed')}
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
                Generate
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
