import { useState, type InputHTMLAttributes, type ReactNode, type TextareaHTMLAttributes } from 'react';
import { cx } from './cx';

/** A label over its control, with an optional note under it. */
export function Field({ label, note, children }: { label: ReactNode; note?: ReactNode; children: ReactNode }) {
  return (
    <label>
      <span>{label}</span>
      {children}
      {note ? <small className="dim">{note}</small> : null}
    </label>
  );
}

/** A fact to read, where Edit would show a field. */
export function Fact({ label, value }: { label: string; value?: string }) {
  return (
    <div className="fct">
      <span>{label}</span>
      <p>{value || <span className="dim">Not written</span>}</p>
    </div>
  );
}

export interface TextAreaProps extends Omit<TextareaHTMLAttributes<HTMLTextAreaElement>, 'onChange' | 'value'> {
  label: string;
  value: string;
  onChange: (value: string) => void;
  /** Shows how much of maxLength is used. */
  counter?: boolean;
  note?: string;
}

export function TextArea({ label, value, onChange, counter, note, maxLength, ...rest }: TextAreaProps) {
  const area = <textarea value={value} maxLength={maxLength} onChange={(e) => onChange(e.target.value)} {...rest} />;
  if (!counter || !maxLength) return <Field label={label} note={note}>{area}</Field>;
  return (
    <label>
      <span className="lb">
        <span>{label}</span>
        <span data-c="" className={cx(value.length >= maxLength && 'bad')}>
          {value.length}/{maxLength}
        </span>
      </span>
      {area}
    </label>
  );
}

export interface TextFieldProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'onChange' | 'value'> {
  label: string;
  value: string;
  onChange: (value: string) => void;
}

export function TextField({ label, value, onChange, ...rest }: TextFieldProps) {
  return (
    <Field label={label}>
      <input value={value} onChange={(e) => onChange(e.target.value)} {...rest} />
    </Field>
  );
}

export interface NumberFieldProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'onChange' | 'value'> {
  label: string;
  unit: string;
  value: number | '';
  onChange: (value: number | '') => void;
  /** In one line: label, number, unit. Else the unit stands in the label. */
  inline?: boolean;
}

export function NumberField({ label, unit, value, onChange, inline, ...rest }: NumberFieldProps) {
  // what is being typed stays on screen until the field is left, also when it is no number yet
  const [typed, setTyped] = useState<string | null>(null);
  const input = (
    <input
      type="number"
      value={typed ?? value}
      onChange={(e) => {
        const text = e.target.value;
        setTyped(text);
        onChange(text === '' ? '' : Number(text));
      }}
      onBlur={() => setTyped(null)}
      {...rest}
    />
  );
  if (!inline) return <Field label={`${label}, ${unit}`}>{input}</Field>;
  return (
    <label className="row">
      <span className="dim">{label}</span>
      {input}
      <span className="dim">{unit}</span>
    </label>
  );
}
