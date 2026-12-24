import type { ButtonHTMLAttributes, ReactNode } from 'react';
import { cx } from './cx';
import { Icon } from './Icon';
import type { IconName } from './icons';

export interface Segment {
  id: string;
  label: string;
  icon?: IconName;
  title?: string;
  disabled?: boolean;
  props?: ButtonHTMLAttributes<HTMLButtonElement> & Record<`data-${string}`, string>;
}

export interface SegmentedProps {
  label: string;
  segments: Segment[];
  /** The chosen one, if one is. */
  value?: string;
  onChange: (id: string) => void;
  /** md: full width. lens: small, in one line. rms: the tools of a floor plan. */
  look?: 'md' | 'lens' | 'rms';
  disabled?: boolean;
  /** What else stands in the row, like the upload button. */
  children?: ReactNode;
}

export function Segmented({ label, segments, value, onChange, look = 'md', disabled, children }: SegmentedProps) {
  const Box = look === 'lens' ? 'span' : 'div';
  return (
    <Box className={look} role="group" aria-label={label}>
      {segments.map((s) => (
        <button
          key={s.id}
          type="button"
          className={cx(s.icon && 'it', s.id === value && 'on')}
          aria-pressed={s.id === value}
          title={s.title}
          disabled={disabled || s.disabled}
          onClick={() => onChange(s.id)}
          {...s.props}
        >
          {s.icon && <Icon name={s.icon} />}
          {s.label}
        </button>
      ))}
      {children}
    </Box>
  );
}
