import { memo } from 'react';
import { Button, cx, Icon } from '../../components';
import { filmEffectAfter } from '../../lib/flow';
import { useFilm } from '../../state';
import { filmOf, gapLabel, nextFrame } from './flow';
import { useAsk } from './shared';

export const Gap = memo(function Gap({ id, onInsert }: { id: number; onInsert: (after: number) => void }) {
  const label = useFilm((s) => gapLabel(s.project, id));
  const toScene = useFilm((s) => nextFrame(s.project, id)?.scene ?? false);
  const joined = useFilm((s) => !!(s.project.trans as Record<number, unknown> | undefined)?.[id]);
  const effect = useFilm((s) => {
    const film = filmOf(s.project);
    const f = film.frames.find((x) => x.id === id);
    return !!f && !!filmEffectAfter(film, f);
  });
  const ask = useAsk();
  const box = 'tw:relative tw:mt-26 tw:h-(--ch,126px) tw:w-116 tw:flex-none';
  if (label === undefined) return <div className={box} />;
  const words = label === 'Hard cut' ? 'Cut' : label;
  return (
    <div className={cx(box, 'tw:group/gap')}>
      {joined && <span className="tw:absolute tw:inset-x-0 tw:top-1/2 tw:-mt-1 tw:border-t-2 tw:border-acc" />}
      <Button
        variant="bare"
        className="tw:group/tr tw:absolute tw:inset-x-8 tw:top-[calc(50%-17px)] tw:grid tw:justify-items-center tw:gap-5 tw:p-0! tw:hover:bg-transparent!"
        title={label}
        aria-label={`${toScene ? 'To the next scene' : 'Transition'}: ${label}`}
        onClick={() => ask({ kind: 'transition', id })}
        data-a="trans"
        data-id={id}
      >
        <i
          className={cx(
            'tw:grid tw:size-34 tw:place-items-center tw:rounded-full',
            joined ? 'tw:bg-acc tw:text-on tw:group-hover/tr:bg-acc2' : effect ? 'tw:bg-ink tw:text-bg' : 'tw:bg-line tw:text-ink tw:group-hover/tr:bg-edge',
          )}
        >
          <Icon name={joined || effect ? 'join' : 'cut'} className="tw:size-16" />
        </i>
        <span className={cx('tw:line-clamp-2 tw:text-xs tw:leading-[1.3]', joined ? 'tw:text-ink' : 'tw:text-dim')}>{words}</span>
      </Button>
      <Button
        variant="bare"
        className="tw:absolute tw:-bottom-27 tw:left-1/2 tw:-translate-x-1/2 tw:px-6! tw:py-5! tw:text-xs tw:whitespace-nowrap tw:opacity-0 tw:group-hover/gap:opacity-100 tw:focus:opacity-100"
        onClick={() => onInsert(id)}
        data-a="add"
      >
        Add frame
      </Button>
    </div>
  );
});
