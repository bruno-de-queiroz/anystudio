import { cx } from './cx';
import type { DataProps } from './data';

export interface ThumbProps extends DataProps {
  image?: string;
  /** A character sheet: its first face shows. */
  sheet?: boolean;
  /** A sound shows a wave. */
  sound?: boolean;
  className?: string;
}

const BOX = 'tw:block tw:aspect-16/10 tw:overflow-hidden tw:rounded-md tw:bg-(color:--thumb,var(--tw-color-field))';

/** The small picture of an asset. */
export function Thumb({ image, sheet, sound, className, ...rest }: ThumbProps) {
  if (sound)
    return (
      <span className={cx(BOX, className)} data-thumb="" {...rest}>
        <svg className="tw:block tw:size-full tw:text-dim" viewBox="0 0 96 60">
          {[14, 30, 20, 40, 26, 44, 18, 34, 12].map((h, i) => (
            <rect key={i} x={13 + i * 8} y={30 - h / 2} width="4" height={h} rx="2" fill="currentColor" />
          ))}
        </svg>
      </span>
    );
  return (
    <span
      className={cx(BOX, sheet ? 'tw:bg-[length:330%_auto] tw:bg-position-[7%_3%]' : 'tw:bg-cover tw:bg-center', className)}
      data-thumb=""
      style={image ? { backgroundImage: `url("${image}")` } : undefined}
      {...rest}
    />
  );
}
