import type { SelectHTMLAttributes } from 'react';

export interface Option {
  value: string;
  label: string;
  disabled?: boolean;
  title?: string;
}

export interface SelectProps extends Omit<SelectHTMLAttributes<HTMLSelectElement>, 'onChange' | 'value'> {
  options: Option[];
  value: string;
  onChange: (value: string) => void;
}

export function Select({ options, value, onChange, ...rest }: SelectProps) {
  return (
    <select value={value} onChange={(e) => onChange(e.target.value)} {...rest}>
      {options.map((o) => (
        <option key={o.value} value={o.value} disabled={o.disabled} title={o.title}>
          {o.label}
        </option>
      ))}
    </select>
  );
}
