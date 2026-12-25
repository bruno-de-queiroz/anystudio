import { memo } from 'react';
import { PicturePicker } from '../../components';
import { versionsOf } from '../../model';
import { shallow, useFileSrc, useFilmActions } from '../../state';
import { useProjectPictures } from '../useProjectPictures';
import { useF } from './data';
import { useVersions } from './useVersions';

export const ChooseImage = memo(function ChooseImage({ id, busy }: { id: number; busy: boolean }) {
  const src = useFileSrc();
  const film = useFilmActions();
  const vers = useF(id, versionsOf, shallow) ?? [];
  const img = useF(id, (f) => f.img);
  const pictures = useProjectPictures();
  const { use, choose, ask, dialog } = useVersions(id);
  const chosen = img ? [img] : [];
  const versions = vers.length > 1 ? vers.map((i, n) => ({ id: i, name: `version ${n + 1}`, image: src(i) })) : [];
  return (
    <>
      <PicturePicker
        label="Choose image"
        disabled={busy}
        groups={[
          { title: 'Versions of this frame', pictures: versions, chosen, onPick: (i) => i !== img && use(i), onDelete: (i) => ask([i]) },
          { title: 'Pictures in this project', pictures, chosen, onPick: (i) => choose(id, () => film.addPicture(id, { file: i })) },
        ]}
      />
      {dialog}
    </>
  );
});
