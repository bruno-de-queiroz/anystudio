import type { ReactNode } from 'react';
import { cx } from './cx';
import { IconButton } from './IconButton';
import type { IconName } from './icons';

export interface Flyout {
  icon: IconName;
  label: string;
  open: boolean;
  onToggle: () => void;
  /** Names the list inside; often the same as label. */
  content: ReactNode;
}

export interface PictureStageProps {
  image?: string;
  alt?: string;
  /** A canvas, when there is no image. */
  children?: ReactNode;
  /** A short line at the bottom left. */
  note?: string;
  /** Buttons in the top right corner. */
  corner?: ReactNode;
  /** A button at the bottom left that opens a list. */
  flyout?: Flyout;
  /** A ProgressBar. */
  busy?: ReactNode;
  /** bigp cv for a camera view. */
  className?: string;
}

/** A picture or a canvas with what lies on it. */
export function PictureStage({ image, alt = '', children, note, corner, flyout, busy, className }: PictureStageProps) {
  return (
    <div className={cx('bigp', className)}>
      <span className="pic">
        {image ? <img src={image} alt={alt} /> : children}
        {note ? <span className="np">{note}</span> : null}
        {corner ? <span className="lkb">{corner}</span> : null}
        {flyout && (
          <span className="whob">
            {flyout.open && (
              <div className="row" role="group" aria-label={flyout.label}>
                {flyout.content}
              </div>
            )}
            <IconButton icon={flyout.icon} label={flyout.label} aria-expanded={flyout.open} onClick={flyout.onToggle} />
          </span>
        )}
        {busy}
      </span>
    </div>
  );
}
