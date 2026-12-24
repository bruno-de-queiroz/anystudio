import type { DataProps } from '../atoms';
import { NumberSlider } from './NumberSlider';

export interface StrengthFieldProps extends DataProps {
  value: number;
  onChange: (value: number) => void;
  /** Why the chosen model can't use it. */
  reason?: string;
  label?: string;
}

/** How closely the picture follows the figures: the strength of the ControlNet. */
export function StrengthField({ value, onChange, reason, label = 'ControlNet strength', ...rest }: StrengthFieldProps) {
  return (
    <div className="tw:flex tw:items-center tw:gap-8" title={reason} {...rest}>
      <span className="tw:text-sm tw:whitespace-nowrap tw:text-dim">{label}</span>
      <NumberSlider label={label} value={value} onChange={onChange} min={0} max={2} step={0.05} disabled={!!reason} />
    </div>
  );
}
