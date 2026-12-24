import { Checkbox, cx, type CheckboxProps } from '../atoms';

export interface CheckFieldProps extends CheckboxProps {
  label: string;
  /** row: in a form. button: in a button row. panel: small, on the camera panel. */
  look?: 'row' | 'button' | 'panel';
  title?: string;
}

const LOOKS = {
  row: 'tw:flex tw:flex-wrap tw:items-center tw:gap-8',
  button: 'tw:inline-flex tw:cursor-pointer tw:items-center tw:gap-7 tw:text-sm tw:whitespace-nowrap',
  panel: 'tw:flex tw:items-center tw:gap-6 tw:text-sm tw:whitespace-nowrap',
};

/** A tick with its label. */
export function CheckField({ label, look = 'row', title, ...rest }: CheckFieldProps) {
  return (
    <label className={cx(LOOKS[look], rest.disabled && 'tw:opacity-45')} title={title}>
      <Checkbox {...rest} /> {label}
    </label>
  );
}
