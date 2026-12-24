/** What "Add reference" opens: a file, a new asset that comes back as a reference, or a picture of the film. */
import { memo } from 'react';
import { AssetPicker, Button, IconButton, UploadButton, type TileInfo } from '../../../components';
import { MADE, type MadeType } from '../../../model';
import { useFilm } from '../../../state';
import { useFiles } from '../../library/files';

interface Props {
  chosen: string[];
  onToggle: (file: string) => void;
  onFiles: (files: File[]) => void;
  onNew: (type: MadeType) => void;
  onClose: () => void;
}

export const RefPicker = memo(({ chosen, onToggle, onFiles, onNew, onClose }: Props) => {
  const assets = useFilm((s) => s.project.assets);
  const frames = useFilm((s) => s.project.frames);
  const files = useFiles();
  const names = new Map<string, string>();
  for (const f of frames) if (typeof f.img === 'string') names.set(f.img, f.img.split('/').at(-1)!);
  for (const a of assets) if (a.t !== 'Sound') for (const s of a.states) for (const v of s.views) names.set(v.i, a.n);
  const tiles: TileInfo[] = [...names].map(([i, name]) => ({ id: i, name, image: files.src(i), notes: chosen.includes(i) ? ['Chosen'] : undefined }));

  return (
    <section className="tw:mt-10 tw:rounded-lg tw:border tw:border-line tw:p-12" aria-label="Add reference" data-refpick="">
      <div className="tw:flex tw:flex-wrap tw:items-center tw:gap-8">
        <UploadButton label="Choose files" multiple onFiles={onFiles} data-up="C" />
        {(Object.keys(MADE) as MadeType[]).map((t) => (
          <Button key={t} variant="bare" icon="spark" onClick={() => onNew(t)} data-a="refNew">
            New {MADE[t].noun}
          </Button>
        ))}
        <span className="tw:flex-1" />
        <IconButton icon="x" label="Close" onClick={onClose} data-a="refC" />
      </div>
      <div className="tw:max-h-250 tw:overflow-auto">
        <AssetPicker assets={tiles} onPick={onToggle}>
          {!tiles.length && <span className="tw:text-dim">No pictures in this film yet.</span>}
        </AssetPicker>
      </div>
    </section>
  );
});
