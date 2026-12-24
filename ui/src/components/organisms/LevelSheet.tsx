import type { ReactNode } from 'react';
import type { DataProps } from '../atoms';

export interface LevelSheetProps extends DataProps {
  flow: ReactNode;
  left: ReactNode;
  right: ReactNode;
}

export function LevelSheet({ flow, left, right, ...rest }: LevelSheetProps) {
  return (
    <div className="tw:px-16 tw:py-14" {...rest}>
      {flow}
      <div className="tw:mt-12 tw:grid tw:grid-cols-2 tw:gap-24 tw:border-t tw:border-line tw:pt-16 tw:max-[900px]:grid-cols-1">
        <div className="tw:min-w-0">{left}</div>
        <div className="tw:min-w-0">{right}</div>
      </div>
    </div>
  );
}
