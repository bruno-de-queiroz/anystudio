import type { ReactNode } from 'react';
import { cx, IconButton, type DataProps } from '../atoms';
import { useFloat } from './useFloat';

export interface FloatingPanelProps extends DataProps {
  label: string;
  children: ReactNode;
}

const HEADER = 40;

/** Lies over its positioned parent and moves within the nearest [data-float-in]. */
export function FloatingPanel({ label, children, ...rest }: FloatingPanelProps) {
  const { box, style, grip, small, setSmall } = useFloat<HTMLDivElement>(label, HEADER);
  return (
    <div
      ref={box}
      className={cx('tw:absolute tw:top-8 tw:right-8 tw:z-3 tw:rounded-lg tw:border tw:border-line tw:bg-bg tw:shadow-panel', small ? 'tw:w-120' : 'tw:w-[min(252px,100%)]')}
      style={style}
      role="group"
      aria-label={label}
      {...rest}
    >
      <div
        className="tw:flex tw:h-36 tw:cursor-grab tw:touch-none tw:items-center tw:rounded-lg tw:pr-4 tw:pl-12 tw:text-sm tw:text-dim tw:select-none tw:active:cursor-grabbing"
        role="group"
        aria-label={`Move ${label} with the arrow keys`}
        {...grip}
        data-grip=""
      >
        <span className="tw:flex-1">{label}</span>
        <IconButton
          icon={small ? 'plus' : 'minus'}
          label={small ? 'Show the tools' : 'Minimize'}
          aria-expanded={!small}
          onClick={() => setSmall(!small)}
          className="tw:p-5!"
          data-a="panelMin"
        />
      </div>
      {!small && <div className="tw:grid tw:max-h-[max(180px,calc(100cqh_-_110px))] tw:grid-cols-[minmax(0,1fr)] tw:gap-14 tw:overflow-auto tw:p-12 tw:pt-2">{children}</div>}
    </div>
  );
}
