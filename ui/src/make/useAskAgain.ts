import { useCallback } from 'react';
import { useOverlayActions } from '../state';
import { pluralize } from '../lib/flow';
import { useMake } from '.';
import type { NoteChanged } from '../components/organisms';

export function useAskAgain(): NoteChanged {
  const make = useMake();
  const { open } = useOverlayActions();
  return useCallback(
    (before) => {
      const changed = make.changedBy(before);
      const { pictures, previews, clips } = changed;
      const lines = [[pictures, 'picture'], [previews, 'preview'], [clips, 'clip']] as const;
      const counts = lines.filter(([list]) => list.length).map(([list, name]) => pluralize(list.length, name));
      if (!counts.length) return;
      open('confirm', {
        title: 'Regenerate what this note changes?',
        action: 'Regenerate',
        cancel: 'Not now',
        lines: [`Out of date now: ${counts.join(', ')}.`],
        run: () => void make.again(changed),
      });
    },
    [make, open],
  );
}
