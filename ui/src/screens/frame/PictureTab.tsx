import { memo } from 'react';
import { upload } from '../../api/files';
import { Segmented, UploadButton } from '../../components';
import { useFilmActions, useFilmStore, useFrameJob, useOverlayActions } from '../../state';
import { BigPicture } from './BigPicture';
import { ChooseImage } from './ChooseImage';
import { useMore } from './more';
import { PromptForm } from './PromptForm';

export type PictureMode = 'gen' | 'pick';

export const PictureTab = memo(function PictureTab({ id, mode, onMode }: { id: number; mode: PictureMode; onMode: (m: PictureMode) => void }) {
  const film = useFilmActions();
  const store = useFilmStore();
  const { fail } = useOverlayActions();
  const { choosePicture: choose = (_: number, change: () => void) => change() } = useMore();
  const busy = !!useFrameJob(id, 'picture');

  const take = async ([file]: File[]) => {
    const open = store.get().id;
    if (!file || open === null) return;
    try {
      const i = await upload(open, 'frames', file, file.name);
      if (store.get().id === open) choose(id, () => film.addPicture(id, { file: i }));
    } catch (e) {
      fail(e);
    }
  };

  return (
    <>
      <BigPicture id={id} />
      <Segmented
        label="How to make this picture"
        value={mode}
        disabled={busy}
        onChange={(m) => onMode(m as PictureMode)}
        segments={[
          { id: 'gen', label: 'Generate', icon: 'spark', props: { 'data-t': 'gen' } },
          { id: 'pick', label: 'Choose image', icon: 'image', props: { 'data-t': 'pick' } },
        ]}
      >
        <UploadButton look="segment" label="Upload" disabled={busy} onFiles={take} data-up="N" />
      </Segmented>
      {mode === 'pick' ? <ChooseImage id={id} busy={busy} /> : <PromptForm id={id} />}
    </>
  );
});
