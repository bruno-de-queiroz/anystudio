import { Input, type InputProps } from '../atoms';
import { Field } from './Field';

export interface TextFieldProps extends Omit<InputProps, 'onChange' | 'value'> {
  label: string;
  value: string;
  onChange: (value: string) => void;
}

export function TextField({ label, value, onChange, ...rest }: TextFieldProps) {
  return (
    <Field label={label}>
      <Input value={value} onChange={(e) => onChange(e.target.value)} {...rest} />
    </Field>
  );
}
