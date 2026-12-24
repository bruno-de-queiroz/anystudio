import { memo } from 'react';
import { Button, type DataProps } from '../atoms';
import { TextAreaField } from './TextAreaField';

export interface NoteFieldProps extends DataProps {
  name: string;
  label: string;
  value: string;
  limit: number;
  inheritedFrom?: string;
  inheritedText?: string;
  onChange: (text: string) => void;
  onDone: () => void;
  script?: boolean;
}

export const NoteField = memo(function NoteField({ name, label, value, limit, inheritedFrom, inheritedText, onChange, onDone, script, ...rest }: NoteFieldProps) {
  return (
    <div className="tw:mb-12">
      <TextAreaField
        label={label}
        value={value}
        maxLength={limit}
        counter
        action={
          inheritedFrom &&
          value && (
            <Button variant="link" className="tw:ml-10" data-reset={name} onClick={() => (onChange(''), onDone())}>
              {`Use the ${inheritedFrom}'s note`}
            </Button>
          )
        }
        placeholder={inheritedFrom ? `From the ${inheritedFrom}: ${inheritedText}` : ''}
        className={script ? 'tw:font-mono tw:text-sm! tw:leading-[1.5]' : undefined}
        data-n={name}
        onChange={onChange}
        onBlur={onDone}
        {...rest}
      />
    </div>
  );
});
