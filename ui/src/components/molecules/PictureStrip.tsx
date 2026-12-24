import type { ReactNode } from 'react';
import { cx, IconButton, type DataProps, type IconName } from '../atoms';
import { SectionHeader } from './SectionHeader';

export interface StripItem {
  src?: string;
  label: string;
}

export interface PictureStripProps extends DataProps {
  title: string;
  /** Beside the title: "2 of 4". */
  note?: string;
  items: StripItem[];
  /** The one that is chosen. */
  current: number;
  onPick: (index: number) => void;
  /** The name of the picture's button. */
  pickName: (index: number) => string;
  /** The chosen one can't be pressed again. */
  lockCurrent?: boolean;
  /** The small button on a picture; no one where it gives nothing. */
  remove?: (index: number) => { icon: IconName; label: string; run: () => void } | undefined;
  /** After the pictures: the tile that adds one. */
  children?: ReactNode;
}

/** Small pictures in a row, one of them chosen. */
export function PictureStrip({ title, note, items, current, onPick, pickName, lockCurrent, remove, children, ...rest }: PictureStripProps) {
  return (
    <div className="tw:mb-10" {...rest}>
      <SectionHeader title={title}>{note && <span>{note}</span>}</SectionHeader>
      <div className="tw:flex tw:flex-wrap tw:items-start tw:gap-10">
        {items.map((item, n) => {
          const out = remove?.(n);
          return (
            <div className="tw:group tw:relative tw:w-132" key={`${n}:${item.src}`}>
              <button
                type="button"
                className={cx('tw:block tw:w-full tw:cursor-pointer tw:rounded-md tw:border-0 tw:p-3', n === current ? 'tw:bg-acc' : 'tw:bg-transparent tw:hover:bg-field')}
                aria-pressed={n === current}
                aria-label={pickName(n)}
                disabled={lockCurrent && n === current}
                data-n={n}
                onClick={() => onPick(n)}
              >
                <img className="tw:block tw:h-70 tw:w-full tw:rounded-sm tw:object-cover" src={item.src} alt="" />
              </button>
              {out && (
                <IconButton
                  icon={out.icon}
                  label={out.label}
                  data-n={n}
                  onClick={out.run}
                  look="over"
                  className="tw:absolute tw:top-6 tw:right-6 tw:p-4! tw:opacity-0 tw:group-focus-within:opacity-100 tw:group-hover:opacity-100 tw:[@media(hover:none)]:opacity-100"
                />
              )}
              <small className="tw:mt-5 tw:block tw:truncate tw:text-sm tw:text-dim">{item.label}</small>
            </div>
          );
        })}
        {children}
      </div>
    </div>
  );
}
