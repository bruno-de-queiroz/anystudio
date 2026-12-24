import {
  Select as Base,
  SelectContent,
  SelectInput,
  SelectItem,
  SelectList,
  SelectTrigger,
  SelectValue,
} from '@ui-sdk/react/select';
import type { ButtonHTMLAttributes, ReactNode } from 'react';
import { cx } from './cx';
import type { DataProps } from './data';
import { fieldClass } from './fieldClass';

export interface Option {
  value: string;
  label: string;
  disabled?: boolean;
  /** Why it can't be chosen. */
  title?: string;
}

export interface SelectProps extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'onChange' | 'value'>, DataProps {
  options: Option[];
  /** null shows the placeholder. */
  value: string | null;
  onChange: (value: string) => void;
  placeholder?: ReactNode;
  /** A search field over the list; its placeholder. */
  search?: string;
  small?: boolean;
}

export function Select({ options, value, onChange, placeholder, search, small, className, disabled, ...rest }: SelectProps) {
  return (
    <Base
      value={value}
      items={options.map(({ value, label, disabled }) => ({ value, label, disabled }))}
      onValueChange={(v) => v !== null && onChange(v as string)}
      disabled={disabled}
    >
      <SelectTrigger
        className={cx(
          fieldClass(small),
          'tw:w-full tw:inline-flex tw:min-w-0 tw:cursor-pointer tw:items-center tw:justify-between tw:gap-9 tw:pr-10 tw:text-left tw:hover:bg-field tw:disabled:cursor-default tw:disabled:opacity-45',
          className,
        )}
        {...rest}
      >
        <span className="tw:min-w-0 tw:truncate">
          <SelectValue placeholder={placeholder as string} />
        </span>
        <svg className="tw:size-14 tw:flex-none tw:fill-none tw:stroke-dim tw:stroke-[2.2]" viewBox="0 0 24 24" aria-hidden="true">
          <path d="M6 9l6 6 6-6" />
        </svg>
      </SelectTrigger>
      <SelectContent
        sideOffset={4}
        className="tw:m-0 tw:max-h-(--available-height) tw:min-w-(--anchor-width) tw:overflow-auto tw:rounded-lg tw:border tw:border-line tw:bg-field tw:p-4 tw:text-left tw:text-ink tw:shadow-float"
      >
        {search && <SelectInput className={cx(fieldClass(true), 'tw:w-full tw:mb-4')} placeholder={search} aria-label={search} />}
        <SelectList>
          {options.map((o) => (
            <SelectItem
              key={o.value}
              value={o.value}
              disabled={o.disabled}
              title={o.title}
              data-value={o.value}
              className="tw:cursor-pointer tw:rounded-sm tw:px-10 tw:py-5 tw:whitespace-nowrap tw:data-highlighted:bg-hover tw:data-selected:text-acc2 tw:data-disabled:cursor-default tw:data-disabled:opacity-45"
            >
              {o.label}
            </SelectItem>
          ))}
        </SelectList>
      </SelectContent>
    </Base>
  );
}
