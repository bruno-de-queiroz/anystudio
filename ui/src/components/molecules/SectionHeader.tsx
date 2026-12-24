import type { HTMLAttributes, ReactNode } from 'react';
import { cx, type DataProps } from '../atoms';

export interface SectionHeaderProps extends Omit<HTMLAttributes<HTMLDivElement>, 'title'>, DataProps {
  title: string;
  htmlFor?: string;
  children?: ReactNode;
}

/** A label row with its button or count on the right. */
export function SectionHeader({ title, htmlFor, className, children, ...rest }: SectionHeaderProps) {
  return (
    <div className={cx('tw:mb-4 tw:flex tw:items-baseline tw:justify-between tw:text-sm tw:text-dim', className)} {...rest}>
      {htmlFor ? <label htmlFor={htmlFor}>{title}</label> : <span>{title}</span>}
      {children}
    </div>
  );
}
