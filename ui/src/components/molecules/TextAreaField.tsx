import { cx, TextArea, type TextAreaProps } from '../atoms';
import { Field } from './Field';
import { SectionHeader } from './SectionHeader';

export interface TextAreaFieldProps extends Omit<TextAreaProps, 'onChange' | 'value'> {
  label: string;
  value: string;
  onChange: (value: string) => void;
  /** Shows how much of maxLength is used. */
  counter?: boolean;
  note?: string;
}

export function TextAreaField({ label, value, onChange, counter, note, maxLength, ...rest }: TextAreaFieldProps) {
  const area = <TextArea value={value} maxLength={maxLength} onChange={(e) => onChange(e.target.value)} {...rest} />;
  if (!counter || !maxLength) return <Field label={label} note={note}>{area}</Field>;
  return (
    <label className="tw:block">
      <SectionHeader title={label}>
        <span data-c="" className={cx('tw:ml-auto tw:pl-8 tw:font-mono tw:text-xs', value.length >= maxLength && 'tw:text-bad')}>
          {value.length}/{maxLength}
        </span>
      </SectionHeader>
      {area}
    </label>
  );
}
