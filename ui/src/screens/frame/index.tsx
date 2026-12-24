import { memo, useCallback, useState, type ReactNode } from 'react';
import { cx } from '../../components';
import { useFilm } from '../../state';
import { Drawings } from './Drawings';
import { Notes } from './Notes';
import { PictureColumn, type FrameTab } from './PictureColumn';
import { References } from './References';

export * from './more';
export * from './stage-slot';

export interface FrameScreenProps {
  id: number;
  tab?: string;
  stage?: ReactNode;
}

const COLUMN = 'tw:min-w-0 tw:overflow-auto tw:px-16 tw:py-14 tw:not-first:border-l tw:not-first:border-line tw:max-[900px]:overflow-visible';

const Screen = memo(function Screen({ id, tab: start, stage }: FrameScreenProps) {
  const [tab, setTab] = useState<FrameTab>(start === 'cam' ? 'cam' : 'pic');
  const [drawing, setDrawing] = useState<string | null>(null);
  const toCamera = useCallback(() => setTab('cam'), []);
  return (
    <div
      className={cx(
        'tw:grid tw:h-full tw:min-h-0 tw:grid-rows-[minmax(0,1fr)] tw:max-[900px]:block tw:max-[900px]:overflow-auto',
        drawing ? 'tw:grid-cols-[minmax(0,1fr)_minmax(0,1.6fr)_minmax(0,.9fr)]' : 'tw:grid-cols-[minmax(0,2fr)_minmax(0,.95fr)_minmax(0,1fr)]',
      )}
      data-frame={id}
    >
      <div className={cx(COLUMN, 'tw:flex tw:flex-col tw:min-[901px]:[container-type:size]')}>
        <PictureColumn id={id} tab={tab} onTab={setTab} stage={stage} />
      </div>
      <div className={COLUMN}>
        <Drawings id={id} open={drawing} onOpen={setDrawing} onCamera={tab === 'cam' ? undefined : toCamera} />
        <References id={id} />
      </div>
      <div className={COLUMN}>
        <Notes id={id} />
      </div>
    </div>
  );
});

export default function FrameScreen(props: FrameScreenProps) {
  const there = useFilm((s) => s.project.frames.some((f) => f.id === props.id));
  return there ? <Screen key={props.id} {...props} /> : null;
}
export { FrameScreen };
