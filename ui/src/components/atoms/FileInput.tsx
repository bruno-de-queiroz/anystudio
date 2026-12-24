import type { InputHTMLAttributes } from 'react';
import type { DataProps } from './data';

export interface FileInputProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'onChange' | 'type'>, DataProps {
  onFiles: (files: File[]) => void;
}

export function FileInput({ onFiles, ...rest }: FileInputProps) {
  return (
    <input
      type="file"
      className="tw:absolute tw:size-1 tw:opacity-0"
      onChange={(e) => {
        const files = [...(e.target.files ?? [])];
        e.target.value = '';
        if (files.length) onFiles(files);
      }}
      {...rest}
    />
  );
}
