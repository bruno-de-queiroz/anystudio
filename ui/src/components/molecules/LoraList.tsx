import { Badge, IconButton, Select, Switch, cx, type DataProps } from '../atoms';
import { NumberSlider } from './NumberSlider';
import { STRENGTH } from '../../model/knobs';

export interface LoraLine {
  /** The file. */
  name: string;
  on: boolean;
  strength: number;
  /** What to call it, when the file name says little. */
  label?: string;
  /** speed: fewer steps. Without it the model takes all of them. */
  role?: 'speed';
  /** Added by the user, so it can be taken out. */
  own?: boolean;
  /** Its file is no longer there. */
  gone?: boolean;
}

export interface LoraListProps extends DataProps {
  loras: LoraLine[];
  /** Files that can be added. */
  choices: string[];
  onChange: (name: string, change: { on?: boolean; strength?: number }) => void;
  onAdd: (name: string) => void;
  onRemove: (name: string) => void;
  /** What gets slower without the speed LoRA. */
  makes?: 'picture' | 'clip';
}

/** The LoRAs of a model: on or off, how strong, and the user's own. */
export function LoraList({ loras, choices, onChange, onAdd, onRemove, makes = 'picture', ...rest }: LoraListProps) {
  const free = choices.filter((c) => !loras.some((l) => l.name === c));
  return (
    <div className="tw:grid tw:gap-8" role="group" aria-label="LoRAs" {...rest}>
      {loras.map((l) => {
        const name = l.label ?? l.name;
        return (
          <div key={l.name} data-lora={l.name}>
            <div className="tw:flex tw:items-center tw:gap-8">
              <Switch checked={l.on} onChange={(on) => onChange(l.name, { on })} aria-label={`Use ${name}`} />
              <span className={cx('tw:w-130 tw:flex-none tw:truncate tw:text-sm', !l.on && 'tw:text-dim')} title={l.name}>
                {name}
              </span>
              <NumberSlider label={`Strength of ${name}`} value={l.strength} onChange={(strength) => onChange(l.name, { strength })} {...STRENGTH} />
              {l.own ? (
                <IconButton icon="x" label={`Remove ${name}`} onClick={() => onRemove(l.name)} />
              ) : (
                // keeps the sliders in line
                <span className="tw:w-34 tw:flex-none" />
              )}
            </div>
            {l.gone && <Badge tone="old">File is gone</Badge>}
            {l.role === 'speed' && !l.on && <small className="tw:text-xs tw:text-old">The {makes} takes much longer</small>}
          </div>
        );
      })}
      <Select
        options={free.map((c) => ({ value: c, label: c }))}
        value={null}
        onChange={onAdd}
        placeholder="Add LoRA"
        search="Search"
        aria-label="Add LoRA"
        data-lora-add=""
        small
        disabled={!free.length}
      />
    </div>
  );
}
