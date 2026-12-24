import type { LabelHTMLAttributes, ReactNode } from 'react';
import type { DataProps } from '../atoms';

export interface FieldProps extends LabelHTMLAttributes<HTMLLabelElement>, DataProps {
  label: ReactNode;
  note?: ReactNode;
}

export function Field({ label, note, children, ...rest }: FieldProps) {
  return (
    <label className="tw:block" {...rest}>
      <span className="tw:mb-4 tw:block tw:text-sm tw:text-dim">{label}</span>
      {children}
      {note ? <small className="tw:text-xs tw:text-dim">{note}</small> : null}
    </label>
  );
}
