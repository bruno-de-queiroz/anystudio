import { Switch as Base, SwitchThumb } from '@ui-sdk/react/switch';
import type { DataProps } from './data';

export interface SwitchProps extends DataProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
  disabled?: boolean;
  'aria-label': string;
}

/** On or off. */
export function Switch({ checked, onChange, ...rest }: SwitchProps) {
  return (
    <Base
      checked={checked}
      onCheckedChange={onChange}
      className="tw:relative tw:inline-block tw:h-16 tw:w-28 tw:flex-none tw:cursor-pointer tw:rounded-full tw:border-0 tw:bg-line tw:p-0 tw:hover:bg-line tw:data-checked:bg-acc tw:data-checked:hover:bg-acc2"
      {...rest}
    >
      <SwitchThumb className="tw:absolute tw:top-2 tw:left-2 tw:size-12 tw:rounded-full tw:bg-ink tw:transition-transform tw:data-checked:translate-x-12 tw:data-checked:bg-on" />
    </Base>
  );
}
