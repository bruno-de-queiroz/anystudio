import { memo, useMemo } from 'react';
import { LinkedAssets } from '../../components/organisms';
import { propIn, propOut } from '../../stage';
import { useFrameProps } from '../../stage/useFrameScene';
import { useFilmActions } from '../../state';
import { LikeFrames } from './LikeFrames';

export const References = memo(function References({ id }: { id: number }) {
  const { cast, scenario } = useFrameProps(id);
  const real = !!scenario;
  const film = useFilmActions();
  const placed = useMemo(
    () =>
      real
        ? {
            cast,
            putIn: (prop: string, state?: string) => void film.change('Put prop into frame', (p) => propIn(p, id, prop, state)),
            takeOut: (prop: string) => void film.change('Take prop out of frame', (p) => propOut(p, id, prop)),
          }
        : undefined,
    [cast, real, film, id],
  );
  return <LinkedAssets at={{ level: 'frame', id }} placed={placed} before={(type) => (type === 'Sound' ? <LikeFrames id={id} /> : undefined)} />;
});
