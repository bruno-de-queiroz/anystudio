import { Icon } from './Icon';
import type { IconName } from './icons';

export interface UploadButtonProps {
  label: string;
  onFiles: (files: File[]) => void;
  accept?: string;
  multiple?: boolean;
  disabled?: boolean;
  icon?: IconName;
  /** it up: in a segmented row. it: a plain button. vsa: the dashed tile. */
  look?: 'it up' | 'it' | 'vsa';
  data?: Record<`data-${string}`, string>;
}

export function UploadButton({ label, onFiles, accept = 'image/*', multiple, disabled, icon = 'upload', look = 'it', data }: UploadButtonProps) {
  return (
    <label className={look} inert={disabled}>
      <Icon name={icon} />
      {look === 'vsa' ? <span>{label}</span> : label}
      <input
        type="file"
        accept={accept}
        multiple={multiple}
        disabled={disabled}
        onChange={(e) => {
          const files = [...(e.target.files ?? [])];
          // the same file can be chosen again
          e.target.value = '';
          if (files.length) onFiles(files);
        }}
        {...data}
      />
    </label>
  );
}
