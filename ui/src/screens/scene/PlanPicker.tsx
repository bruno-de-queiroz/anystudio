import { Button, Dialog, type DataProps } from '../../components/atoms';
import { AssetTile, UploadButton } from '../../components/molecules';
import { AssetGrid } from '../../components/organisms';
import { fileSrc, upload } from '../../api/files';

export interface PlanPickerProps extends DataProps {
  open: boolean;
  filmId: string;
  /** Pictures already in the film that can be a floor plan. */
  choices: string[];
  current?: string;
  onPick: (file: string) => void;
  onClose: () => void;
}

const nameOf = (file: string) => file.split('/').at(-1) ?? file;

/** The pictures of the film, or one uploaded, as a floor plan. */
export function PlanPicker({ open, filmId, choices, current, onPick, onClose, ...rest }: PlanPickerProps) {
  const uploadFile = async (files: File[]) => {
    const file = files[0];
    if (file) onPick(await upload(filmId, 'maps', file, file.name));
  };
  return (
    <Dialog open={open} onClose={onClose} title="Choose a floor plan" {...rest}>
      <p className="tw:mt-0 tw:text-sm tw:text-dim">
        A picture of the place seen from above. It is only for you: it lies under the cameras and is never sent to a model.
      </p>
      <AssetGrid className="tw:mt-0">
        <UploadButton look="tile" label="Upload" onFiles={uploadFile} />
        {choices.map((file) => (
          <AssetTile key={file} asset={{ id: file, name: nameOf(file), image: fileSrc(filmId, file) }} on={file === current} title={`Use ${nameOf(file)}`} onPick={() => onPick(file)} />
        ))}
      </AssetGrid>
      <div className="tw:mt-16 tw:flex tw:justify-end">
        <Button onClick={onClose}>Cancel</Button>
      </div>
    </Dialog>
  );
}
