/** The folders of a type, or the files of a folder. */
import { memo } from 'react';
import { AssetGrid, AssetTile, Button } from '../../components';
import { assetsIn, CATEGORY, foldersOf, type Asset, type Id } from '../../model';
import { useAsset, useFilm } from '../../state';
import { useFiles } from './files';
import { tileOf } from './tile';
import type { Place } from './Tree';

const fileKind = (a: Asset) =>
  a.t === 'Character' ? (a.states[0]!.views[0]?.multi === '' ? 'One picture' : 'Character sheet') : a.t === 'Sound' ? 'Sound' : 'Picture';

const File = memo(({ id, onOpen, onDelete }: { id: Id; onOpen: (id: Id) => void; onDelete: (id: Id) => void }) => {
  const asset = useAsset(id);
  const files = useFiles();
  if (!asset) return null;
  const notes = [fileKind(asset), ...(asset.states.length > 1 ? [`${asset.states.length} states`] : [])];
  return (
    <AssetTile
      asset={tileOf(asset, files.src, notes)}
      onPick={() => onOpen(id)}
      corner={{ icon: 'trash', label: `Delete ${asset.n}`, onClick: () => onDelete(id) }}
      props={{ 'data-asset': id }}
    />
  );
});

const Folder = memo(({ cat, dir, onGo }: Place & { onGo: (to: Place) => void }) => {
  // the first one with a picture stands for the folder
  const first = useFilm((s) => {
    const list = assetsIn(s.project, cat, dir);
    return (list.find((a) => a.states[0]!.views.length) ?? list[0])?.id;
  });
  const count = useFilm((s) => assetsIn(s.project, cat, dir).length);
  const asset = useFilm((s) => s.project.assets.find((a) => a.id === first));
  const files = useFiles();
  const shown = asset ? tileOf(asset, files.src) : undefined;
  return (
    <AssetTile
      asset={{ ...shown, id: dir, name: dir, notes: [`${count} ${count === 1 ? 'file' : 'files'}`] }}
      onPick={() => onGo({ cat, dir })}
      props={{ 'data-folder': dir }}
    />
  );
});

interface Props extends Place {
  onGo: (to: Place) => void;
  onOpen: (id: Id) => void;
  onDelete: (id: Id) => void;
}

export const FolderView = memo(({ cat, dir, onGo, onOpen, onDelete }: Props) => {
  const list = useFilm((s) => (dir ? assetsIn(s.project, cat, dir).map((a) => a.id) : foldersOf(s.project, cat)));
  const empty = list.length ? undefined : dir ? 'This folder is empty. Add a file on the right.' : 'Nothing here yet.';
  return (
    <div className="tw:overflow-auto tw:border-x tw:border-line tw:px-16 tw:py-14" data-folderview="">
      <div className="tw:mb-12 tw:flex tw:items-center tw:gap-6">
        <Button variant="bare" className="tw:text-acc!" onClick={() => onGo({ cat, dir: '' })}>
          {CATEGORY[cat]}
        </Button>
        {dir && (
          <>
            <span className="tw:text-dim">/</span>
            <b>{dir}</b>
          </>
        )}
      </div>
      <AssetGrid empty={empty} className="tw:grid-cols-[repeat(auto-fill,minmax(150px,1fr))]! tw:gap-x-12! tw:gap-y-16!">
        {list.map((x) =>
          dir ? <File key={x} id={x} onOpen={onOpen} onDelete={onDelete} /> : <Folder key={x} cat={cat} dir={x} onGo={onGo} />,
        )}
      </AssetGrid>
    </div>
  );
});
