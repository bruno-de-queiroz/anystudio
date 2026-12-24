import type { HTMLAttributes } from 'react';
import { cx } from './cx';
import type { DataProps } from './data';

export interface BadgeProps extends HTMLAttributes<HTMLSpanElement>, DataProps {
  /** acc: "In". old: something to look after. */
  tone?: 'acc' | 'old';
}

export function Badge({ tone = 'acc', className, ...rest }: BadgeProps) {
  return (
    <span
      className={cx('tw:rounded-sm tw:px-5 tw:text-xs tw:whitespace-nowrap', tone === 'acc' ? 'tw:bg-acc tw:text-on' : 'tw:border tw:border-old tw:text-old', className)}
      {...rest}
    />
  );
}
