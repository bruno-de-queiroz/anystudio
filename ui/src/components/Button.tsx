import type { ButtonHTMLAttributes } from 'react';
import { cx } from './cx';
import { Icon } from './Icon';
import type { IconName } from './icons';

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  /** go starts work, bare has no line, danger deletes. */
  variant?: 'go' | 'bare' | 'danger';
  icon?: IconName;
  small?: boolean;
}

export function Button({ variant, icon, small, className, type = 'button', children, ...rest }: ButtonProps) {
  return (
    <button type={type} className={cx(variant, icon && 'it', small && 'sm', className)} {...rest}>
      {icon && <Icon name={icon} />}
      {children}
    </button>
  );
}
