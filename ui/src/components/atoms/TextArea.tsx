import type { Ref, TextareaHTMLAttributes } from 'react';
import { cx } from './cx';
import type { DataProps } from './data';
import { fieldClass } from './fieldClass';

export interface TextAreaProps extends TextareaHTMLAttributes<HTMLTextAreaElement>, DataProps {
  ref?: Ref<HTMLTextAreaElement>;
}

export function TextArea({ className, ...rest }: TextAreaProps) {
  return <textarea className={cx(fieldClass(), 'tw:w-full tw:min-h-58 tw:resize-y', className)} {...rest} />;
}
