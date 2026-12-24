import { AlertDialog, AlertDialogClose, AlertDialogContent, AlertDialogTitle } from '@ui-sdk/react/alert-dialog';
import type { ReactNode } from 'react';
import { Button, buttonClass, cx, dialogClass, type DataProps } from '../atoms';

export interface ConfirmDialogProps extends DataProps {
  open: boolean;
  title: string;
  /** The button that does it. */
  action: string;
  onConfirm: () => void;
  onCancel: () => void;
  danger?: boolean;
  /** Why it can't be done now. */
  error?: string;
  children?: ReactNode;
}

/** The question before something is done. */
export function ConfirmDialog({ open, title, action, onConfirm, onCancel, danger, error, children, ...rest }: ConfirmDialogProps) {
  return (
    <AlertDialog open={open} onOpenChange={(o) => !o && onCancel()}>
      <AlertDialogContent className={cx(dialogClass, 'tw:w-[min(560px,94vw)]')} {...rest}>
        <AlertDialogTitle className="tw:mt-0 tw:mb-12 tw:text-lg tw:font-bold">{title}</AlertDialogTitle>
        {children}
        <p className="tw:text-bad" role="alert">
          {error}
        </p>
        <div className="tw:mt-16 tw:flex tw:flex-wrap tw:items-center tw:justify-end tw:gap-8">
          <AlertDialogClose className={buttonClass()} data-answer="no">
            Cancel
          </AlertDialogClose>
          {/* not a Close part: the question stays until the owner closes it, so an error can show */}
          <Button variant={danger ? 'danger' : 'go'} onClick={onConfirm} data-answer="yes">
            {action}
          </Button>
        </div>
      </AlertDialogContent>
    </AlertDialog>
  );
}
