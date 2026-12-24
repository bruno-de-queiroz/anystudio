/* Going to the camera of a frame brings its stage up to what the frame links to: the shape of its place is
   read once, somebody new comes in, and everybody has the height of their asset. None of it is a step back */
import { useEffect } from 'react';
import type { Resolved } from '../model';
import { useOverlayActions } from '../state';
import type { StageContext } from './context';
import { arrange, syncHeights } from './edits';
import { readPlace } from './jobs';
import { backgroundOf, roomOf } from './scene';

/* pictures whose shape could not be read: they are a plain room until the page is loaded again */
const unreadable = new Set<string>();

const NO_SHAPE =
  'The 3D shape of this place could not be read, so the camera shows a plain room. Try a picture that shows its floor.';

interface Watched {
  cast: Resolved[];
  who: unknown;
  placed: string | undefined;
}

export function useArrange(ctx: StageContext, frame: number, quietly: <T>(run: () => T) => T, { cast, who, placed }: Watched) {
  const { fail } = useOverlayActions();
  useEffect(() => {
    const background = backgroundOf(cast);
    const picture = background?.views[0]!.i;
    const run = () => {
      const plain = !!picture && unreadable.has(picture);
      const next = (p: ReturnType<StageContext['project']>) => syncHeights(arrange(p, frame, plain));
      if (next(ctx.project()) !== ctx.project()) quietly(() => ctx.film.result(next));
    };
    if (!background || roomOf(background.state) || unreadable.has(picture!)) return run();
    const failed = (error: unknown) => {
      unreadable.add(picture!);
      run();
      fail(error);
    };
    readPlace(ctx, frame, background).then((room) => {
      if (room && !room.geo.p.some(Boolean)) failed(new Error(NO_SHAPE));
    }, failed);
  }, [ctx, frame, quietly, cast, who, placed, fail]);
}
