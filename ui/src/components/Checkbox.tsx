import type { InputHTMLAttributes } from 'react';

export interface CheckboxProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'onChange' | 'checked' | 'type'> {
  label: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  /** row in a form, kb in a button row, row txs small on the camera panel. */
  look?: 'row' | 'kb' | 'row txs';
  title?: string;
}

export function Checkbox({ label, checked, onChange, look = 'row', title, ...rest }: CheckboxProps) {
  return (
    <label className={look} title={title}>
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} {...rest} /> {label}
    </label>
  );
}
