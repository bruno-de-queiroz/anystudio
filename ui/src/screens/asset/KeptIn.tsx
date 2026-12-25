import { memo, useState } from 'react';
import { CheckField, Field, Select } from '../../components';
import { ASSET_TYPES, CATEGORY, categoryOf, diskCategory, folderOf, foldersOf, madeType, moveToFolder, slug, type AssetType, type Id, type Project } from '../../model';
import { useAsset, useFilm, useFilmActions, useOverlayActions } from '../../state';
import { useFiles } from '../library/files';
import { changeAsset, type Kept } from './changes';

const renamed = (p: Project, was: string, now: string): Project =>
  JSON.parse(JSON.stringify(p).replaceAll(JSON.stringify(was), JSON.stringify(now))) as Project;

export const KeptIn = memo(({ id }: { id: Id }) => {
  const asset = useAsset(id) as Kept;
  const places = useFilm((s) => ASSET_TYPES.flatMap((c) => foldersOf(s.project, c).map((d) => JSON.stringify([c, d]))));
  const film = useFilmActions();
  const files = useFiles();
  const { fail } = useOverlayActions();
  const [moving, setMoving] = useState(false);

  async function move(value: string) {
    const [cat, dir] = JSON.parse(value) as [AssetType, string];
    setMoving(true);
    try {
      for (const was of new Set(asset.states.flatMap((s) => s.views.map((v) => v.i)))) {
        const now = await files.move(was, `${diskCategory(cat)}/${slug(dir)}`);
        film.result((p) => renamed(p, was, now));
      }
      film.result((p) => moveToFolder(p, id, cat, dir));
    } catch (e) {
      fail(e);
    }
    setMoving(false);
  }

  return (
    <>
      <Field label="Folder">
        <Select
          aria-label="Folder"
          disabled={moving}
          value={JSON.stringify([categoryOf(asset), folderOf(asset)])}
          options={places.map((value) => {
            const [c, d] = JSON.parse(value) as [AssetType, string];
            return { value, label: `${CATEGORY[c]} / ${d}` };
          })}
          onChange={(v) => void move(v)}
          data-mv=""
        />
      </Field>
      <CheckField label="Send to H3 as a reference" checked={!asset.team} onChange={(on) => film.change('Edit asset', (p) => changeAsset(p, id, (a) => ({ ...a, team: !on })))} data-rsend="" />
      {madeType(asset.t) && (
        <CheckField label="Use Film Visual Style" checked={!asset.ownStyle} onChange={(on) => film.change('Edit asset', (p) => changeAsset(p, id, (a) => ({ ...a, ownStyle: !on })))} data-style="" />
      )}
    </>
  );
});
