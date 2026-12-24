/** The types and, under the open one, its folders. */
import { memo } from 'react';
import { Button, cx } from '../../components';
import { ASSET_TYPES, assetsIn, CATEGORY, categoryOf, foldersOf, type AssetType } from '../../model';
import { useFilm } from '../../state';

export interface Place {
  cat: AssetType;
  dir: string;
}

const Entry = ({ label, count, on, sub, onClick, ...rest }: { label: string; count: number; on: boolean; sub?: boolean; onClick: () => void; 'data-c': string; 'data-d'?: string }) => (
  <Button variant="bare" className={cx('tw:flex tw:w-full tw:gap-8 tw:text-left', sub && 'tw:pl-26!', on && 'tw:bg-field! tw:text-ink!', !sub && 'tw:text-ink')} aria-current={on || undefined} onClick={onClick} {...rest}>
    <span className="tw:truncate">{label}</span>
    <span className="tw:ml-auto tw:text-xs tw:text-dim">{count || ''}</span>
  </Button>
);

export const Tree = memo(({ cat, dir, onGo }: Place & { onGo: (to: Place) => void }) => {
  const counts = useFilm((s) => ASSET_TYPES.map((c) => s.project.assets.filter((a) => categoryOf(a) === c).length));
  // each folder with its count, as one text so that other changes draw nothing
  const folders = useFilm((s) => foldersOf(s.project, cat).map((d) => JSON.stringify([d, assetsIn(s.project, cat, d).length])));
  return (
    <nav className="tw:overflow-auto tw:px-16 tw:py-14" aria-label="Folders" data-tree="">
      {ASSET_TYPES.map((c, k) => (
        <div key={c}>
          <Entry label={CATEGORY[c]} count={counts[k]!} on={c === cat && !dir} onClick={() => onGo({ cat: c, dir: '' })} data-c={c} />
          {c === cat &&
            folders.map((f) => {
              const [d, n] = JSON.parse(f) as [string, number];
              return <Entry key={d} sub label={d} count={n} on={d === dir} onClick={() => onGo({ cat: c, dir: d })} data-c={c} data-d={d} />;
            })}
        </div>
      ))}
    </nav>
  );
});
