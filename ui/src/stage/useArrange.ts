import { useEffect } from 'react';
import type { Resolved } from '../model';
import { useOverlayActions } from '../state';
import { arrangeFrame } from './arrange';
import type { StageContext } from './context';

interface Watched {
  cast: Resolved[];
  who: unknown;
  placed: string | undefined;
}

export function useArrange(ctx: StageContext, frame: number, quietly: <T>(run: () => T) => T, { cast, who, placed }: Watched) {
  const { fail } = useOverlayActions();
  useEffect(() => {
    arrangeFrame(ctx, frame, quietly).catch(fail);
  }, [ctx, frame, quietly, cast, who, placed, fail]);
}
