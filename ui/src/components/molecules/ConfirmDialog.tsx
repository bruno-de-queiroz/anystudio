import { AlertDialog, AlertDialogClose, AlertDialogContent, AlertDialogTitle } from '@ui-sdk/react/alert-dialog';
import type { ReactNode } from 'react';
import { Button, buttonClass, cx, dialogClass, dialogTitleClass, type DataProps } from '../atoms';

export interface ConfirmDialogProps extends DataProps {
  open: boolean;
  title: string;
  action: string;
  cancel?: string;
  onConfirm: () => void;
  onCancel: () => void;
  danger?: boolean;
  error?: string;
  children?: ReactNode;
}

export function ConfirmDialog({ open, title, action, cancel = 'Cancel', onConfirm, onCancel, danger, error, children, ...rest }: ConfirmDialogProps) {
  return (
    <AlertDialog open={open} onOpenChange={(o) => !o && onCancel()}>
      <AlertDialogContent className={cx(dialogClass, 'tw:w-[min(560px,94vw)]')} {...rest}>
        <AlertDialogTitle className={dialogTitleClass}>{title}</AlertDialogTitle>
        {children}
        <p className="tw:text-bad" role="alert">
          {error}
        </p>
        <div className="tw:mt-16 tw:flex tw:flex-wrap tw:items-center tw:justify-end tw:gap-8">
          <AlertDialogClose className={buttonClass()} data-answer="no">
            {cancel}
          </AlertDialogClose>
          <Button variant={danger ? 'danger' : 'go'} onClick={onConfirm} data-answer="yes">
            {action}
          </Button>
        </div>
      </AlertDialogContent>
    </AlertDialog>
  );
}
