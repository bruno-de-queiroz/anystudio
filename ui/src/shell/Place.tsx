import { CatchBoundary, type ErrorComponentProps } from '@tanstack/react-router';
import type { ReactNode } from 'react';

const failed = ({ error }: ErrorComponentProps) => (
  <p className="tw:text-bad" role="alert">
    {error instanceof Error ? error.message : String(error)}
  </p>
);

/** Around each screen: when one fails, the others and the header go on. */
export function Place({ of, children }: { of: string | number; children: ReactNode }) {
  return (
    <CatchBoundary getResetKey={() => of} errorComponent={failed}>
      {children}
    </CatchBoundary>
  );
}
