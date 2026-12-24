import type { ReactNode } from 'react';
import { cx, IconButton, Popover, type DataProps, type IconName } from '../atoms';

export interface Flyout {
  icon: IconName;
  label: string;
  open: boolean;
  onToggle: () => void;
  content: ReactNode;
}

export interface PictureStageProps extends DataProps {
  image?: string;
  alt?: string;
  /** A canvas, or what lies on the image. */
  children?: ReactNode;
  /** A short line at the bottom left. */
  note?: string;
  /** Buttons in the top right corner. */
  corner?: ReactNode;
  /** A button at the bottom left that opens a list. */
  flyout?: Flyout;
  /** A ProgressBar. */
  busy?: ReactNode;
  /** Its width where it stands; the height follows from --ar. */
  className?: string;
}

/** A picture or a canvas with what lies on it. */
export function PictureStage({ image, alt = '', children, note, corner, flyout, busy, className, ...rest }: PictureStageProps) {
  return (
    <div className={cx('tw:mx-auto tw:block', className ?? 'tw:w-full')} {...rest}>
      <span className="tw:relative tw:block tw:aspect-(--ar,1.75) tw:overflow-hidden tw:rounded-md tw:bg-picture tw:[&>canvas]:absolute tw:[&>canvas]:inset-0 tw:[&>canvas]:size-full">
        {image ? <img className="tw:absolute tw:inset-0 tw:size-full tw:object-cover" src={image} alt={alt} /> : null}
        {children}
        {note ? <span className={cx('tw:absolute tw:bottom-8 tw:rounded-sm tw:bg-shade-strong tw:px-8 tw:py-2 tw:text-xs', flyout ? 'tw:left-50' : 'tw:left-10')}>{note}</span> : null}
        {corner ? <span className="tw:absolute tw:top-8 tw:right-8 tw:z-1 tw:flex tw:gap-6">{corner}</span> : null}
        {flyout && (
          <span className="tw:absolute tw:bottom-8 tw:left-8 tw:z-2">
            <Popover
              label={flyout.label}
              open={flyout.open}
              onOpenChange={(o) => o !== flyout.open && flyout.onToggle()}
              trigger={<IconButton icon={flyout.icon} label={flyout.label} look="over" />}
              className="tw:flex tw:flex-wrap tw:items-center tw:gap-8"
            >
              {flyout.content}
            </Popover>
          </span>
        )}
        {busy}
      </span>
    </div>
  );
}
