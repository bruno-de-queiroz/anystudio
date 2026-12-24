import { Popover as Base, PopoverContent, PopoverTrigger } from '@ui-sdk/react/popover';
import type { ReactElement, ReactNode } from 'react';
import { cx } from './cx';
import type { DataProps } from './data';
import { popupClass } from './popupClass';

export interface PopoverProps extends DataProps {
  /** The button that opens it. */
  trigger: ReactElement;
  /** Names what is inside. */
  label: string;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  side?: 'top' | 'bottom';
  align?: 'start' | 'center' | 'end';
  className?: string;
  children: ReactNode;
}

/** A flyout beside its button. */
export function Popover({ trigger, label, open, onOpenChange, side = 'top', align = 'start', className, children, ...rest }: PopoverProps) {
  return (
    <Base open={open} onOpenChange={onOpenChange && ((o) => onOpenChange(o))}>
      <PopoverTrigger render={trigger} />
      <PopoverContent
        side={side}
        align={align}
        sideOffset={8}
        aria-label={label}
        className={cx(popupClass, 'tw:max-h-(--available-height) tw:bg-panel tw:p-12', className)}
        {...rest}
      >
        {children}
      </PopoverContent>
    </Base>
  );
}
