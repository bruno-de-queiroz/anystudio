import { buttonClass, cx, FileInput, Icon, type DataProps, type IconName } from '../atoms';

export interface UploadButtonProps extends DataProps {
  label: string;
  onFiles: (files: File[]) => void;
  accept?: string;
  multiple?: boolean;
  disabled?: boolean;
  icon?: IconName;
  /** button: a plain button. segment: in a segmented row. tile: the dashed tile. */
  look?: 'button' | 'segment' | 'tile';
}

const LOOKS = {
  button: buttonClass({ icon: true }, 'tw:relative'),
  segment:
    'tw:relative tw:flex tw:cursor-pointer tw:items-center tw:justify-center tw:gap-6 tw:rounded-sm tw:px-4 tw:py-6 tw:text-sm tw:whitespace-nowrap tw:hover:bg-hover',
  tile: 'tw:relative tw:grid tw:h-76 tw:w-132 tw:cursor-pointer tw:place-content-center tw:justify-items-center tw:gap-4 tw:rounded-md tw:border tw:border-dashed tw:border-line tw:text-sm tw:hover:bg-field',
};

export function UploadButton({ label, onFiles, accept = 'image/*', multiple, disabled, icon = 'upload', look = 'button', ...rest }: UploadButtonProps) {
  return (
    <label className={cx(LOOKS[look], 'tw:focus-within:outline-2 tw:focus-within:outline-acc', disabled && 'tw:opacity-45')} inert={disabled}>
      <Icon name={icon} />
      {look === 'tile' ? <span>{label}</span> : label}
      <FileInput accept={accept} multiple={multiple} disabled={disabled} onFiles={onFiles} {...rest} />
    </label>
  );
}
