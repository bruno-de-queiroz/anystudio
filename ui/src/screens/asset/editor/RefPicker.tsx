import { memo } from 'react';
import { Button, PicturePicker, UploadButton } from '../../../components';
import { MADE, type MadeType } from '../../../model';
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
  return (
    <PicturePicker
      label="Add reference"
      groups={[{ pictures, chosen, onPick: onToggle }]}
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
