import { Dialog as Base, DialogContent, DialogTitle } from '@ui-sdk/react/dialog';
import type { KeyboardEventHandler, ReactNode } from 'react';
import { cx } from './cx';
import type { DataProps } from './data';
import { dialogClass, dialogTitleClass } from './dialogClass';

export interface DialogProps extends DataProps {
  open: boolean;
  onClose: () => void;
  title?: string;
  label?: string;
  tools?: ReactNode;
  onKeyDown?: KeyboardEventHandler;
  size?: 'big' | 'view' | 'full';
  children: ReactNode;
}

const SIZES = {
  big: 'tw:w-[min(1240px,97vw)]',
  view: 'tw:flex tw:h-[94vh]! tw:max-h-none! tw:w-[96vw] tw:max-w-none tw:flex-col',
  full: 'tw:flex tw:h-[95vh]! tw:max-h-none! tw:w-[98vw] tw:max-w-none tw:flex-col tw:overflow-hidden! tw:p-0!',
};

/** The width at which a picture of this shape fits a `view` dialog, with its tools above and below. */
export const fitView = (ratio: number) => ({ maxWidth: `calc((94vh - 230px) * ${ratio})` });

export function Dialog({ open, onClose, title, label, tools, size, children, ...rest }: DialogProps) {
  return (
    <Base open={open} onOpenChange={(o) => !o && onClose()} closeOnOutsidePress={false}>
      <DialogContent aria-label={label} className={cx(dialogClass, size ? SIZES[size] : 'tw:w-[min(560px,94vw)]')} {...rest}>
        {title && (
          <div className="tw:mb-12 tw:flex tw:flex-wrap tw:items-center tw:gap-8">
            <DialogTitle className={cx(dialogTitleClass, 'tw:mr-auto tw:mb-0!')}>{title}</DialogTitle>
            {tools}
          </div>
        )}
        {children}
      </DialogContent>
    </Base>
  );
}
