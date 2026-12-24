import { memo } from 'react';
import { Button, cx } from '../../components';
import { useGo } from '../../routes';
import { DEFAULT_FORMAT, formatOf, type RoleId } from '../../model';
import { useFilm, useSelection } from '../../state';
import { FilmChip, Tags } from './Tags';
import { brief, type Noted } from './text';

export const BLOCK = 'tw:-ml-10 tw:block tw:w-[calc(100%+20px)] tw:border-0! tw:px-10! tw:py-8! tw:text-left';

export const FilmBlock = memo(function FilmBlock({ role }: { role: RoleId }) {
  const text = useFilm((s) => brief(s.project.film as Noted, 'film', role));
  const format = useFilm((s) => String(s.project.film.format ?? DEFAULT_FORMAT));
  const picked = useSelection((s) => s.scene === undefined && s.frame === undefined);
  const go = useGo();
  return (
    <>
      <Button variant="bare" className={cx(BLOCK, 'tw:text-ink!')} onClick={go.film} data-pk="film" aria-current={picked || undefined}>
        <b className={cx('tw:text-lg', picked && 'tw:text-acc')}>Whole film</b>
        <br />
        <span className="tw:text-dim">{text}</span>
      </Button>
      <div className="tw:mb-20">
        <Tags level="film" role={role}>
          <FilmChip onClick={go.film}>
            {format} {formatOf(format).name}
          </FilmChip>
        </Tags>
      </div>
    </>
  );
});
