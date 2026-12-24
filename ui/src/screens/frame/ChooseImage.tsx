import { memo } from 'react';
import { AssetGrid, AssetTile, VersionStrip } from '../../components';
import { projectPictures, versionsOf } from '../../model';
import { shallow, useFileSrc, useFilm, useFilmActions } from '../../state';
import { useF } from './data';
import { useVersions } from './useVersions';

export const ChooseImage = memo(function ChooseImage({ id, busy }: { id: number; busy: boolean }) {
  const src = useFileSrc();
  const film = useFilmActions();
  const vers = useF(id, versionsOf, shallow) ?? [];
  const img = useF(id, (f) => f.img);
  const all = useFilm((s) => projectPictures(s.project), shallow);
  const { use, ask, dialog } = useVersions(id);
  return (
    <div>
      <VersionStrip
        images={vers.map(src)}
        current={vers.indexOf(img ?? '')}
        onUse={(n) => !busy && use(vers[n]!)}
        onDelete={(n) => ask([vers[n]!])}
      />
      <span className="tw:text-sm tw:text-dim">Pictures in this project</span>
      <AssetGrid>
        {all.map((i) => (
          <AssetTile
            key={i}
            asset={{ id: i, name: i.startsWith('data:') ? 'Picture' : i.split('/').at(-1)!, image: src(i) }}
            on={i === img}
            disabled={busy}
            title={`Use ${i.split('/').at(-1)}`}
            onPick={() => film.addPicture(id, { file: i })}
          />
        ))}
      </AssetGrid>
      {dialog}
    </div>
  );
});
