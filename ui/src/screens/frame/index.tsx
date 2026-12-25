import { memo, useCallback, useState, type ReactNode } from 'react';
import { Columns } from '../../components/organisms';
import { useFilm, useFilmStore } from '../../state';
import { frameOf } from './data';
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

const Screen = memo(function Screen({ id, tab: start, stage }: FrameScreenProps) {
  const store = useFilmStore();
  const [tab, setTab] = useState<FrameTab>(() => (start === 'cam' || !frameOf(store.get().project, id)?.img ? 'cam' : 'pic'));
  const toCamera = useCallback(() => setTab('cam'), []);
  return (
    <Columns
      data-frame={id}
      main={<PictureColumn id={id} tab={tab} onTab={setTab} stage={stage} />}
      middle={
        <>
          <Drawings id={id} onCamera={tab === 'cam' ? undefined : toCamera} />
          <References id={id} />
        </>
      }
      side={<Notes id={id} />}
    />
  );
});

export default function FrameScreen(props: FrameScreenProps) {
  const there = useFilm((s) => s.project.frames.some((f) => f.id === props.id));
  return there ? <Screen key={props.id} {...props} /> : null;
}
export { FrameScreen };
