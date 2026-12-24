import { Checkbox as Base, CheckboxIndicator } from '@ui-sdk/react/checkbox';
import type { DataProps } from './data';

export interface CheckboxProps extends DataProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
  disabled?: boolean;
  id?: string;
  'aria-label'?: string;
}

/** The box alone; a label around it names it. */
export function Checkbox({ checked, onChange, ...rest }: CheckboxProps) {
  return (
    <Base
      checked={checked}
      onCheckedChange={(c) => onChange(c === true)}
      className="tw:my-3 tw:mr-3 tw:ml-4 tw:inline-grid tw:size-13 tw:flex-none tw:cursor-pointer tw:place-items-center tw:rounded-xs tw:border tw:border-tick-edge tw:bg-tick tw:p-0 tw:align-middle tw:hover:bg-tick tw:data-checked:border-acc tw:data-checked:bg-acc tw:data-checked:hover:bg-acc2 tw:data-disabled:cursor-default tw:data-disabled:opacity-45"
      {...rest}
    >
      <CheckboxIndicator className="tw:leading-0">
        <svg className="tw:size-11 tw:fill-none tw:stroke-bg tw:stroke-[4]" viewBox="0 0 24 24" aria-hidden="true">
          <path d="M4 12.500l5.500 5.500L20 7" />
        </svg>
      </CheckboxIndicator>
    </Base>
  );
}
