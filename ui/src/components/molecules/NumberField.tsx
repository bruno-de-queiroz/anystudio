import { useState } from 'react';
import { cx, Input, type InputProps } from '../atoms';
import { Field } from './Field';

export interface NumberFieldProps extends Omit<InputProps, 'onChange' | 'value'> {
  label: string;
  unit: string;
  value: number | '';
  onChange: (value: number | '') => void;
  /** In one line: label, number, unit. Else the unit stands in the label. */
  inline?: boolean;
}

export function NumberField({ label, unit, value, onChange, inline, className, ...rest }: NumberFieldProps) {
  // what is being typed stays on screen until the field is left, also when it is no number yet
  const [typed, setTyped] = useState<string | null>(null);
  const input = (
    <Input
      type="number"
      value={typed ?? value}
      onChange={(e) => {
        const text = e.target.value;
        setTyped(text);
        onChange(text === '' ? '' : Number(text));
      }}
      onBlur={() => setTyped(null)}
      className={cx(inline && 'tw:w-74!', className)}
      {...rest}
    />
  );
  if (!inline) return <Field label={`${label}, ${unit}`}>{input}</Field>;
  return (
    <label className="tw:flex tw:flex-wrap tw:items-center tw:gap-8">
      <span className="tw:text-dim">{label}</span>
      {input}
      <span className="tw:text-dim">{unit}</span>
    </label>
  );
}
