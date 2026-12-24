import { useState } from 'react';
import { Input, Slider, type DataProps } from '../atoms';

export interface NumberSliderProps extends DataProps {
  label: string;
  value: number;
  onChange: (value: number) => void;
  min: number;
  max: number;
  step: number;
  disabled?: boolean;
}

/** A slider with its number; both set the same value. */
export function NumberSlider({ label, value, onChange, min, max, step, disabled, ...rest }: NumberSliderProps) {
  const [typed, setTyped] = useState<string | null>(null);
  return (
    <span className="tw:flex tw:min-w-0 tw:flex-1 tw:items-center tw:gap-6" {...rest}>
      <Slider label={label} value={value} onChange={onChange} min={min} max={max} step={step} disabled={disabled} />
      <Input
        small
        type="number"
        aria-label={label}
        className="tw:w-62! tw:flex-none tw:font-mono"
        min={min}
        max={max}
        step={step}
        disabled={disabled}
        value={typed ?? value}
        onChange={(e) => {
          setTyped(e.target.value);
          const n = Number(e.target.value);
          if (e.target.value !== '' && n >= min && n <= max) onChange(n);
        }}
        onBlur={() => setTyped(null)}
      />
    </span>
  );
}
