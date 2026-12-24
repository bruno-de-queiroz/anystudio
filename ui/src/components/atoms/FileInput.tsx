import type { InputHTMLAttributes } from 'react';
import type { DataProps } from './data';

export interface FileInputProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'onChange' | 'type'>, DataProps {
  onFiles: (files: File[]) => void;
}

/** The browser's own file input; hidden behind the label that holds it. */
export function FileInput({ onFiles, ...rest }: FileInputProps) {
  return (
    <input
      type="file"
      className="tw:absolute tw:size-1 tw:opacity-0"
      onChange={(e) => {
        const files = [...(e.target.files ?? [])];
        // the same file can be chosen again
        e.target.value = '';
        if (files.length) onFiles(files);
      }}
      {...rest}
    />
  );
}
