import type { SVGProps } from 'react';
import { cx } from './cx';
import type { DataProps } from './data';
import { ICONS, type IconName } from './icons';

export interface IconProps extends Omit<SVGProps<SVGSVGElement>, 'name'>, DataProps {
  name: IconName;
}

export function Icon({ name, className, ...rest }: IconProps) {
  return (
    <svg
      className={cx(
        'tw:block tw:size-18 tw:flex-none tw:fill-none tw:stroke-current tw:stroke-[1.8] tw:[stroke-linecap:round] tw:[stroke-linejoin:round]',
        className,
      )}
      viewBox="0 0 24 24"
      aria-hidden="true"
      {...rest}
    >
      <path d={ICONS[name]} />
    </svg>
  );
}
