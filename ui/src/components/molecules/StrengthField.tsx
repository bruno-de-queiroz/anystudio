import type { DataProps } from '../atoms';
import { STRENGTH } from '../../model/knobs';
import { NumberSlider } from './NumberSlider';

export interface StrengthFieldProps extends DataProps {
  value: number;
  onChange: (value: number) => void;
  reason?: string;
  label?: string;
  range?: typeof STRENGTH;
}

export function StrengthField({ value, onChange, reason, label = 'ControlNet strength', range = STRENGTH, ...rest }: StrengthFieldProps) {
  return (
    <div className="tw:flex tw:items-center tw:gap-8" title={reason} {...rest}>
      <span className="tw:text-sm tw:whitespace-nowrap tw:text-dim">{label}</span>
      <NumberSlider label={label} value={value} onChange={onChange} {...range} disabled={!!reason} />
    </div>
  );
}
