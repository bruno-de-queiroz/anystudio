import { useId, type ReactNode } from 'react';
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
  action?: ReactNode;
}

export function TextAreaField({ label, value, onChange, counter, note, action, maxLength, ...rest }: TextAreaFieldProps) {
  const id = useId();
  const area = <TextArea value={value} maxLength={maxLength} onChange={(e) => onChange(e.target.value)} {...rest} />;
  if (!counter || !maxLength) return <Field label={label} note={note}>{area}</Field>;
  // not a label around it all: a click on the words would press the button
  return (
    <div>
      <SectionHeader title={label} htmlFor={id}>
        {action}
        <span data-c="" className={cx('tw:ml-auto tw:pl-8 tw:font-mono tw:text-xs', value.length >= maxLength && 'tw:text-bad')}>
          {value.length}/{maxLength}
        </span>
      </SectionHeader>
      <TextArea id={id} value={value} maxLength={maxLength} onChange={(e) => onChange(e.target.value)} {...rest} />
    </div>
  );
}
