import { memo, useCallback, useState } from 'react';
import { IconButton } from '../../components';
import type { Id } from '../../model';
import { DeleteAsset } from '../asset/DeleteAsset';
import { AssetEditor } from '../asset/editor/AssetEditor';
import { AssetScreen } from '../asset';
import { FolderView } from './FolderView';
import { Side } from './Side';
import { Tree, type Place } from './Tree';

export interface LibraryScreenProps {
  onClose: () => void;
}

export const LibraryScreen = memo(({ onClose }: LibraryScreenProps) => {
  const [place, go] = useState<Place>({ cat: 'Character', dir: '' });
  const [open, setOpen] = useState<Id>();
  const [making, setMaking] = useState(false);
  const [deleting, setDeleting] = useState<Id>();
  const onNew = useCallback(() => setMaking(true), []);
  const back = useCallback(() => setOpen(undefined), []);

  if (making)
    return (
      <AssetEditor
        type={place.cat}
        onBack={(asset) => {
          setMaking(false);
          setOpen(asset);
        }}
      />
    );
  if (open) return <AssetScreen asset={open} onClose={back} onLeave={onClose} />;

  return (
    <div className="tw:flex tw:min-h-0 tw:flex-1 tw:flex-col" data-place="library">
      <div className="tw:flex tw:items-center tw:justify-between tw:border-b tw:border-line tw:px-16 tw:py-10">
        <b>Assets</b>
        <IconButton icon="x" label="Close" onClick={onClose} data-a="close" />
      </div>
      <div className="tw:grid tw:min-h-0 tw:flex-1 tw:grid-rows-[minmax(0,1fr)] tw:grid-cols-[230px_minmax(0,1fr)_300px] tw:max-[900px]:block tw:max-[900px]:overflow-auto">
        <Tree cat={place.cat} dir={place.dir} onGo={go} />
        <FolderView cat={place.cat} dir={place.dir} onGo={go} onOpen={setOpen} onDelete={setDeleting} />
        <Side cat={place.cat} dir={place.dir} onGo={go} onNew={onNew} />
      </div>
      {deleting && <DeleteAsset id={deleting} onClose={() => setDeleting(undefined)} />}
    </div>
  );
});
