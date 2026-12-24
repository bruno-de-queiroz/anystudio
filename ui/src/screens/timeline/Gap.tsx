/** The transition after a frame: a join or film effect, or a hard cut. Nothing after the last frame of the film. */
import { memo } from 'react';
import { Icon } from '../../components';
import { useFilm } from '../../state';
import { gapLabel, nextFrame } from './flow';
import { useAsk } from './shared';

export const Gap = memo(function Gap({ id }: { id: number }) {
  const label = useFilm((s) => gapLabel(s.project, id));
  const toScene = useFilm((s) => nextFrame(s.project, id)?.scene ?? false);
  const ask = useAsk();
  if (label === undefined) return null;
  const cut = label === 'Hard cut';
  const text = `${toScene ? 'To the next scene' : 'Transition'}: ${label}`;
  return (
    <button
      type="button"
      data-a="trans"
      data-id={id}
      title={label}
      aria-label={text}
      onClick={() => ask({ kind: 'transition', id })}
      className="tw:flex tw:w-24 tw:flex-none tw:cursor-pointer tw:items-center tw:justify-center tw:border-0 tw:bg-transparent tw:p-0 tw:text-dim tw:hover:text-ink"
    >
      <Icon name={cut ? 'cut' : 'join'} className="tw:size-18" />
    </button>
  );
});
