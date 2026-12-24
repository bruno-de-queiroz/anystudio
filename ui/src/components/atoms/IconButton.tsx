import { Button as Base } from '@ui-sdk/react/button';
import { buttonClass } from './buttonClass';
import { Icon } from './Icon';
import type { IconName } from './icons';
import type { PressableProps } from './pressable';
import { Tooltip } from './Tooltip';

export interface IconButtonProps extends PressableProps {
  icon: IconName;
  /** The name for screen readers, and the tooltip when there is no tip. */
  label: string;
  tip?: string;
  /** over: on top of a picture. */
  look?: 'over';
}

export function IconButton({ icon, label, tip, look, className, type = 'button', ...rest }: IconButtonProps) {
  return (
    <Tooltip text={tip ?? label}>
      <Base type={type as 'button'} className={buttonClass({ variant: look ?? 'icon' }, className)} aria-label={label} {...rest}>
        <Icon name={icon} />
      </Base>
    </Tooltip>
  );
}
