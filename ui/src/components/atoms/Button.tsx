import { Button as Base } from '@ui-sdk/react/button';
import { buttonClass, type ButtonVariant } from './buttonClass';
import { Icon } from './Icon';
import type { IconName } from './icons';
import type { PressableProps } from './pressable';

export interface ButtonProps extends PressableProps {
  variant?: Exclude<ButtonVariant, 'icon' | 'over'>;
  icon?: IconName;
  small?: boolean;
}

export function Button({ variant, icon, small, className, type = 'button', children, ...rest }: ButtonProps) {
  return (
    <Base type={type as 'button'} className={buttonClass({ variant, small, icon: !!icon }, className)} {...rest}>
      {icon && <Icon name={icon} />}
      {children}
    </Base>
  );
}
