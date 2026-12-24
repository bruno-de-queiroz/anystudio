import { Dialog as Base, DialogContent, DialogTitle } from '@ui-sdk/react/dialog';
import type { ReactNode } from 'react';
import { cx } from './cx';
import type { DataProps } from './data';
import { dialogClass, dialogTitleClass } from './dialogClass';

export interface DialogProps extends DataProps {
  open: boolean;
  onClose: () => void;
  title?: string;
  label?: string;
  size?: 'big' | 'view' | 'full';
  children: ReactNode;
}

const SIZES = {
  big: 'tw:w-[min(1240px,97vw)]',
  view: 'tw:flex tw:h-[94vh]! tw:max-h-none! tw:w-[96vw] tw:max-w-none tw:flex-col',
  full: 'tw:flex tw:h-[95vh]! tw:max-h-none! tw:w-[98vw] tw:max-w-none tw:flex-col tw:overflow-hidden! tw:p-0!',
};

export function Dialog({ open, onClose, title, label, size, children, ...rest }: DialogProps) {
  return (
    <Base open={open} onOpenChange={(o) => !o && onClose()} closeOnOutsidePress={false}>
      <DialogContent aria-label={label} className={cx(dialogClass, size ? SIZES[size] : 'tw:w-[min(560px,94vw)]')} {...rest}>
        {title && <DialogTitle className={dialogTitleClass}>{title}</DialogTitle>}
        {children}
      </DialogContent>
    </Base>
  );
}
