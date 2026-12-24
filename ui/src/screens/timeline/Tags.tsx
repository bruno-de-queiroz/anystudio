import { memo, type ReactNode } from 'react';
import { Button, Icon, Thumb, type IconName } from '../../components';
import { useGo } from '../../routes';
import type { Place, RoleId } from '../../model';
import { resolvedAt, shallow, useFileSrc, useFilm } from '../../state';
import { sees } from './text';

function useOwn(at: Place, role: RoleId) {
  return useFilm(
    (s) =>
      resolvedAt(s.project, at)
        .filter((r) => r.from === at.level && sees(role, r.asset.t))
        .map((r) => JSON.stringify([r.asset.id, r.asset.n, r.asset.t, r.views[0]?.i ?? '', r.views[0]?.multi === 'body'])),
    shallow,
  ).map((x) => JSON.parse(x) as [string, string, IconName, string, boolean]);
}

const CHIP = 'tw:inline-flex tw:items-center tw:gap-6 tw:rounded-md! tw:px-8! tw:py-3! tw:text-xs!';

export const Tags = memo(function Tags({ level, id, role, children }: { level: 'film' | 'scene'; id?: number; role: RoleId; children?: ReactNode }) {
  const own = useOwn(level === 'film' ? { level } : { level, id: id! }, role);
  const go = useGo();
  if (!own.length && !children) return null;
  return (
    <div className="tw:-ml-8 tw:flex tw:flex-wrap tw:gap-x-6 tw:gap-y-4 tw:pt-2 tw:pb-6">
      {children}
      {own.map(([asset, name, type]) => (
        <Button key={asset} variant="bare" className={CHIP} title={type} onClick={() => go.asset(asset)} data-a="view" data-k={asset}>
          <Icon name={type} className="tw:size-15" />
          {name}
        </Button>
      ))}
    </div>
  );
});

export const FilmChip = ({ onClick, children }: { onClick: () => void; children: ReactNode }) => (
  <Button variant="bare" className={CHIP} title="Change the format" onClick={onClick} data-fmt="">
    <Icon name="frame" className="tw:size-15" />
    {children}
  </Button>
);

export const Mini = memo(function Mini({ id, role }: { id: number; role: RoleId }) {
  const own = useOwn({ level: 'frame', id }, role).slice(0, 4);
  const src = useFileSrc();
  const go = useGo();
  return own.map(([asset, name, type, file, sheet]) => (
    <Button
      key={asset}
      variant="bare"
      className="tw:w-44 tw:flex-none tw:p-0! tw:hover:brightness-125"
      title={name}
      aria-label={`Open ${name}`}
      onClick={() => go.asset(asset)}
      data-a="view"
      data-k={asset}
    >
      <Thumb image={file ? src(file) : undefined} sheet={sheet} sound={type === 'Sound'} className="tw:w-full tw:rounded-sm!" />
    </Button>
  ));
});
