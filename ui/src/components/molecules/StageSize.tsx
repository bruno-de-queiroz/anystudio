import type { CSSProperties, ReactNode } from 'react';
import type { DataProps } from '../atoms';

export interface StageSizeProps extends DataProps {
  most: string;
  ratio?: number;
  children: ReactNode;
  below?: ReactNode;
}

/** The one size and place of a picture and of its camera view, so that nothing moves between the two. */
export function StageSize({ most, ratio, children, below, ...rest }: StageSizeProps) {
  const style = { '--ar': ratio, '--wide': `min(100cqw, calc(${most} * var(--ar, 1.75)))` } as CSSProperties;
  return (
    <div className="tw:@container" data-float-in="" {...rest}>
      <div style={style}>
        <div className="tw:relative tw:mx-auto tw:aspect-(--ar,1.75) tw:w-(--wide)" data-stage-size="">{children}</div>
        {below && <div className="tw:mt-12">{below}</div>}
      </div>
    </div>
  );
}
