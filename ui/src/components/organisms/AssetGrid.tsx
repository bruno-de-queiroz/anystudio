import type { HTMLAttributes, ReactNode } from 'react';
import { cx, type DataProps } from '../atoms';

export interface AssetGridProps extends HTMLAttributes<HTMLDivElement>, DataProps {
  children?: ReactNode;
  empty?: string;
}

/** Tiles in rows. */
export function AssetGrid({ children, empty, className, ...rest }: AssetGridProps) {
  return (
    <div className={cx('tw:mt-8 tw:grid tw:grid-cols-3 tw:gap-x-8 tw:gap-y-10', className)} {...rest}>
      {children}
      {empty ? <p className="tw:col-span-full tw:text-dim">{empty}</p> : null}
    </div>
  );
}
