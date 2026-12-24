import { ToggleGroup, Toggle } from '@ui-sdk/react/toggle';
import type { ReactNode } from 'react';
import { cx, Icon, type DataProps, type IconName } from '../atoms';

export interface Segment {
  id: string;
  label: string;
  icon?: IconName;
  title?: string;
  disabled?: boolean;
  /** data-* hooks. */
  props?: DataProps;
}

export interface SegmentedProps extends DataProps {
  label: string;
  segments: Segment[];
  /** The chosen one, if one is. */
  value?: string;
  onChange: (id: string) => void;
  /** md: full width. lens: small, in one line. tools: the tools of a floor plan. */
  look?: 'md' | 'lens' | 'tools';
  disabled?: boolean;
  className?: string;
  /** What else stands in the row, like the upload button. */
  children?: ReactNode;
}

const BOXES = {
  md: 'tw:my-12 tw:grid tw:grid-cols-3 tw:gap-2 tw:rounded-md tw:border tw:border-line tw:p-2',
  lens: 'tw:inline-flex tw:rounded-md tw:border tw:border-line tw:p-2',
  tools: 'tw:inline-flex tw:gap-2 tw:rounded-md tw:bg-field tw:p-2',
};
const ITEM = 'tw:cursor-pointer tw:border-0 tw:bg-transparent tw:whitespace-nowrap tw:disabled:pointer-events-none tw:disabled:opacity-45';
const PICKED = 'tw:hover:bg-field tw:data-pressed:bg-tint tw:data-pressed:text-acc2 tw:data-pressed:hover:bg-tint';
const ITEMS = {
  md: `tw:justify-center tw:rounded-sm tw:px-4 tw:py-6 tw:text-sm ${PICKED}`,
  lens: `tw:flex-1 tw:rounded-md tw:px-10 tw:py-4 tw:font-mono tw:text-xs ${PICKED}`,
  tools: 'tw:min-h-28 tw:rounded-md tw:px-10 tw:py-4 tw:text-sm tw:hover:bg-field tw:data-pressed:bg-acc tw:data-pressed:text-on',
};

/** One of a few, side by side. */
export function Segmented({ label, segments, value, onChange, look = 'md', disabled, className, children, ...rest }: SegmentedProps) {
  return (
    <ToggleGroup
      render={look === 'lens' ? <span /> : <div />}
      className={cx(BOXES[look], className)}
      aria-label={label}
      value={value === undefined ? [] : [value]}
      // pressing the chosen one again keeps it chosen and says so
      onValueChange={(v, details) => {
        details.cancel();
        const id = (v as string[]).find((x) => x !== value) ?? value;
        if (id !== undefined) onChange(id);
      }}
      {...rest}
    >
      {segments.map((s) => (
        <Toggle
          key={s.id}
          value={s.id}
          title={s.title}
          disabled={disabled || s.disabled}
          className={cx(ITEM, ITEMS[look], s.icon && 'tw:inline-flex tw:items-center tw:gap-8')}
          {...s.props}
        >
          {s.icon && <Icon name={s.icon} />}
          {s.label}
        </Toggle>
      ))}
      {children}
    </ToggleGroup>
  );
}
