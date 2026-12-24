import type { CSSProperties, ReactNode } from 'react';
import type { DataProps } from '../atoms';
import { CameraPanel, type CameraPanelProps } from './CameraPanel';
import { PictureStage, type PictureStageProps } from './PictureStage';

export interface CameraStageProps extends DataProps, Partial<Pick<PictureStageProps, 'corner' | 'flyout' | 'busy'>> {
  panel: CameraPanelProps;
  controls?: ReactNode;
  maxHeight?: string;
  ratio?: number;
  below?: ReactNode;
  children: ReactNode;
}

export function CameraStage({ panel, controls, maxHeight, ratio, below, children, corner, flyout, busy, ...rest }: CameraStageProps) {
  const size = { '--ar': ratio, maxWidth: maxHeight && `calc(${maxHeight} * var(--ar, 1.75))` } as CSSProperties;
  return (
    <div className="tw:@container" {...rest}>
      <div className="tw:grid tw:gap-12 tw:@min-[641px]:grid-cols-[minmax(0,1fr)_252px] tw:@min-[641px]:grid-rows-[auto_1fr] tw:@min-[641px]:items-start">
        <div className="tw:mx-auto tw:w-full" style={size}>
          <PictureStage corner={corner} flyout={flyout} busy={busy}>
            {children}
          </PictureStage>
        </div>
        <div className="tw:@min-[641px]:row-span-2">
          <CameraPanel {...panel} data-knobs="">
            {controls}
          </CameraPanel>
        </div>
        {below}
      </div>
    </div>
  );
}
