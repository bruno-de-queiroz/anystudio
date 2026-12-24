import { createToaster, Toast, ToastAction, ToastRegion, ToastTitle } from '@ui-sdk/react/toast';
import { buttonClass } from './buttonClass';
import type { DataProps } from './data';

export { createToaster };
/** The app's messages: toaster('Lamp deleted', { action: { label: 'Undo', onAction } }). */
export const toaster = createToaster();

export interface ToasterProps extends DataProps {
  queue?: typeof toaster;
}

/** Where the messages show, at the bottom of the page. */
export function Toaster({ queue = toaster, ...rest }: ToasterProps) {
  return (
    <ToastRegion
      toaster={queue}
      side="bottom"
      align="center"
      className="tw:fixed tw:inset-x-0 tw:top-auto tw:bottom-20 tw:m-auto tw:flex tw:w-fit tw:flex-col tw:items-center tw:gap-8 tw:overflow-visible tw:border-0 tw:bg-transparent tw:p-0"
      {...rest}
    >
      {() => (
        <Toast className="tw:flex tw:items-center tw:gap-14 tw:rounded-xl tw:bg-field tw:py-8 tw:pr-8 tw:pl-16 tw:text-ink tw:shadow-float">
          <ToastTitle className="tw:m-0 tw:text-base tw:font-normal" />
          <ToastAction className={buttonClass({}, 'tw:text-acc2!')} />
        </Toast>
      )}
    </ToastRegion>
  );
}
