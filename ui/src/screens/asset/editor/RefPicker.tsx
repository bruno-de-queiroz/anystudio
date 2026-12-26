import { memo } from 'react';
import { Button, PicturePicker, UploadButton } from '../../../components';
import { MADE, type MadeType } from '../../../model';
import { useFilm } from '../../../state';
import { useProjectPictures } from '../../useProjectPictures';

interface Props {
  chosen: string[];
  onToggle: (file: string) => void;
  onFiles: (files: File[]) => void;
  onNew: (type: MadeType) => void;
  onClose: () => void;
}

export const RefPicker = memo(({ chosen, onToggle, onFiles, onNew, onClose }: Props) => {
  const pictures = useProjectPictures();
  const assets = useFilm((s) => s.project.assets);
  const sheets = new Set(assets.filter((a) => a.t === 'Prop').map((a) => a.states[0]!.views[0]?.i));
  const group = (title: string, props: boolean) => ({ title, pictures: pictures.filter((p) => sheets.has(p.id) === props), chosen, onPick: onToggle });
  return (
    <PicturePicker
      label="Add reference"
      groups={[group('Prop sheets', true), group('Pictures', false)]}
      empty="No pictures in this film yet."
      onClose={onClose}
      actions={
        <>
          <UploadButton label="Choose files" multiple onFiles={onFiles} data-up="C" />
          {(Object.keys(MADE) as MadeType[]).map((t) => (
            <Button key={t} variant="bare" icon="spark" onClick={() => onNew(t)} data-a="refNew">
              New {MADE[t].noun}
            </Button>
          ))}
        </>
      }
      data-refpick=""
    />
  );
});
