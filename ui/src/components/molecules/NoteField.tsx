import { memo } from 'react';
import { Button, type DataProps } from '../atoms';
import { TextAreaField } from './TextAreaField';

export interface NoteFieldProps extends DataProps {
  /** The field's key, as the model has it. */
  name: string;
  label: string;
  value: string;
  limit: number;
  /** The level above that has a note for this field, and the note. */
  inheritedFrom?: string;
  inheritedText?: string;
  onChange: (text: string) => void;
  onDone: () => void;
}

/** One note of a department. Empty, it shows what it follows; with its own text, it can give that up. */
export const NoteField = memo(function NoteField({ name, label, value, limit, inheritedFrom, inheritedText, onChange, onDone, ...rest }: NoteFieldProps) {
  return (
    <div className="tw:mb-12">
      <TextAreaField
        label={label}
        value={value}
        maxLength={limit}
        counter
        placeholder={inheritedFrom ? `From the ${inheritedFrom}: ${inheritedText}` : ''}
        data-n={name}
        onChange={onChange}
        onBlur={onDone}
        {...rest}
      />
      {inheritedFrom && value && (
        <Button small className="tw:mt-6" data-reset={name} onClick={() => onChange('')}>
          {`Use the ${inheritedFrom}'s note`}
        </Button>
      )}
    </div>
  );
});
