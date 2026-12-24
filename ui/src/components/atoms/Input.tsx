import type { InputHTMLAttributes, Ref } from 'react';
import { cx } from './cx';
import type { DataProps } from './data';
import { fieldClass } from './fieldClass';

export interface InputProps extends InputHTMLAttributes<HTMLInputElement>, DataProps {
  small?: boolean;
  ref?: Ref<HTMLInputElement>;
}

export function Input({ small, className, ...rest }: InputProps) {
  return <input className={cx(fieldClass(small), 'tw:w-full', className)} {...rest} />;
}
