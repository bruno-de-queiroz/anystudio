import type { ReactNode } from 'react';
import { Button, type ButtonProps } from './Button';

export interface GenerateRowProps {
  /** A ModelSelect, a MegapixelSelect, a SeedField. */
  model?: ReactNode;
  size?: ReactNode;
  seed?: ReactNode;
  /** Checkboxes before and after the button. */
  options?: ReactNode;
  after?: ReactNode;
  button: ButtonProps & { label: string; [hook: `data-${string}`]: string };
  hint?: string;
}

/** Model, size, seed, options and the main button, always in reach at the bottom of a column. */
export function GenerateRow({ model, size, seed, options, after, button, hint }: GenerateRowProps) {
  const { label, ...rest } = button;
  return (
    <div className="gb gc1 gpin">
      <span className="pmr">
        {model}
        {size}
        {seed}
        {options}
        <Button variant="go" icon="spark" {...rest}>
          {label}
        </Button>
        {after}
      </span>
      <small className="dim">{hint}</small>
    </div>
  );
}
