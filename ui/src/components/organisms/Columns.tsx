import type { ReactNode } from 'react';
import { cx, type DataProps } from '../atoms';

export interface ColumnsProps extends DataProps {
  main: ReactNode;
  middle: ReactNode;
  side: ReactNode;
  wideMiddle?: boolean;
}

const COLUMN = 'tw:min-w-0 tw:overflow-auto tw:px-16 tw:py-14 tw:not-first:border-l tw:not-first:border-line tw:max-[900px]:overflow-visible';

export function Columns({ main, middle, side, wideMiddle, ...rest }: ColumnsProps) {
  return (
    <div
      className={cx(
        'tw:grid tw:h-full tw:min-h-0 tw:grid-rows-[minmax(0,1fr)] tw:max-[900px]:block tw:max-[900px]:overflow-auto',
        wideMiddle ? 'tw:grid-cols-[minmax(0,1fr)_minmax(0,1.6fr)_minmax(0,.9fr)]' : 'tw:grid-cols-[minmax(0,2fr)_minmax(0,.95fr)_minmax(0,1fr)]',
      )}
      {...rest}
    >
      <div className={cx(COLUMN, 'tw:flex tw:flex-col tw:min-[901px]:[container-type:size]')}>{main}</div>
      <div className={COLUMN}>{middle}</div>
      <div className={COLUMN}>{side}</div>
    </div>
  );
}
