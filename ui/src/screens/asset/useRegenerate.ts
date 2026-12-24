/** Making the views of states again after their words or size changed. */
import { useCallback } from 'react';
import { keepVersion, type Id, type Project } from '../../model';
import { useMake } from '../../make';
import { useOverlayActions } from '../../state';
import { message } from './changes';

export type Work = (says: string, run: () => Promise<void>) => Promise<void>;

/** The pictures of before stay as versions. */
export const keepAll = (p: Project, asset: Id, states: Id[]) => states.reduce((next, s) => keepVersion(next, asset, s), p);

export function useRegenerate(work: Work) {
  const make = useMake();
  const { fail } = useOverlayActions();
  return useCallback(
    (asset: Id, states: Id[]) =>
      work('Regenerating views', async () => {
        try {
          for (const state of states) await make.views(asset, state);
        } catch (e) {
          fail(`The views were not made again: ${message(e)}`);
        }
      }),
    [make, work, fail],
  );
}
