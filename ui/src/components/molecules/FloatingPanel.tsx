import type { ReactNode } from 'react';
import type { DataProps } from '../atoms';

export interface FloatingPanelProps extends DataProps {
  label: string;
  children: ReactNode;
}

/** The controls that float over the empty side of a camera view; below it where there is no room. */
export function FloatingPanel({ label, children, ...rest }: FloatingPanelProps) {
  return (
    <div
      className="tw:absolute tw:top-12 tw:right-12 tw:grid tw:max-h-[calc(100%-24px)] tw:w-252 tw:grid-cols-[minmax(0,1fr)] tw:gap-14 tw:overflow-auto tw:rounded-lg tw:border tw:border-line tw:bg-bg tw:p-12 tw:shadow-panel tw:@max-[640px]:static tw:@max-[640px]:mt-10 tw:@max-[640px]:max-h-none tw:@max-[640px]:w-auto tw:@max-[640px]:shadow-none"
      role="group"
      aria-label={label}
      {...rest}
    >
      {children}
    </div>
  );
}
