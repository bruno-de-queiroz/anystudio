import type { ReactNode } from 'react';
import type { DataProps } from '../atoms';

export interface FloatingPanelProps extends DataProps {
  label: string;
  children: ReactNode;
}

export function FloatingPanel({ label, children, ...rest }: FloatingPanelProps) {
  return (
    <div className="tw:grid tw:grid-cols-[minmax(0,1fr)] tw:gap-14 tw:rounded-lg tw:border tw:border-line tw:bg-bg tw:p-12 tw:shadow-panel" role="group" aria-label={label} {...rest}>
      {children}
    </div>
  );
}
