import { Slider as Base, SliderControl, SliderIndicator, SliderThumb, SliderTrack } from '@ui-sdk/react/slider';
import type { DataProps } from './data';

export interface SliderProps extends DataProps {
  label: string;
  value: number;
  onChange: (value: number) => void;
  min: number;
  max: number;
  step: number;
  disabled?: boolean;
}

export function Slider({ label, value, onChange, min, max, step, disabled, ...rest }: SliderProps) {
  return (
    <Base
      value={value}
      onValueChange={(v) => onChange(v as number)}
      min={min}
      max={max}
      step={step}
      disabled={disabled}
      className="tw:min-w-0 tw:flex-1 tw:data-disabled:opacity-45"
      {...rest}
    >
      <SliderControl className="tw:flex tw:h-18 tw:cursor-pointer tw:touch-none tw:items-center tw:px-7">
        <SliderTrack className="tw:relative tw:h-4 tw:w-full tw:rounded-full tw:bg-line">
          <SliderIndicator className="tw:rounded-full tw:bg-acc" />
          <SliderThumb aria-label={label} className="tw:size-14 tw:rounded-full tw:bg-acc tw:has-focus-visible:outline-2 tw:has-focus-visible:outline-offset-2 tw:has-focus-visible:outline-acc" />
        </SliderTrack>
      </SliderControl>
    </Base>
  );
}
