import type { ReactNode } from 'react';
import type { DataProps } from '../atoms';
import { StageSize } from '../molecules';
import { CameraPanel, type CameraPanelProps } from './CameraPanel';
import { PictureStage, type PictureStageProps } from './PictureStage';

export interface CameraStageProps extends DataProps, Partial<Pick<PictureStageProps, 'corner' | 'flyout' | 'busy'>> {
  panel: CameraPanelProps;
  controls?: ReactNode;
  most: string;
  ratio?: number;
  below?: ReactNode;
  children: ReactNode;
}

export function CameraStage({ panel, controls, most, ratio, below, children, corner, flyout, busy, ...rest }: CameraStageProps) {
  return (
    <StageSize most={most} ratio={ratio} below={below} {...rest}>
      <PictureStage corner={corner} cornerAt="left" flyout={flyout} busy={busy}>
        {children}
      </PictureStage>
      <CameraPanel {...panel} data-knobs="">
        {controls}
      </CameraPanel>
    </StageSize>
  );
}
