import { cx, IconButton, type DataProps } from '../atoms';
import { SectionHeader } from './SectionHeader';

export interface VersionStripProps extends DataProps {
  images: string[];
  /** The one in use. */
  current: number;
  onUse: (index: number) => void;
  onDelete: (index: number) => void;
}

/** The former versions of an asset. With one version there is nothing to choose, so nothing shows. */
export function VersionStrip({ images, current, onUse, onDelete, ...rest }: VersionStripProps) {
  if (images.length < 2) return null;
  return (
    <div className="tw:mb-10" {...rest}>
      <SectionHeader title="Versions" />
      <div className="tw:flex tw:flex-wrap tw:gap-10">
        {images.map((src, n) => (
          <div className="tw:group tw:relative tw:w-132" key={`${n}:${src}`}>
            <button
              type="button"
              className={cx('tw:block tw:w-full tw:cursor-pointer tw:rounded-md tw:border-0 tw:p-3', n === current ? 'tw:bg-acc' : 'tw:bg-transparent tw:hover:bg-field')}
              aria-pressed={n === current}
              aria-label={`Use version ${n + 1}`}
              disabled={n === current}
              data-n={n}
              onClick={() => onUse(n)}
            >
              <img className="tw:block tw:h-70 tw:w-full tw:rounded-sm tw:object-cover" src={src} alt="" />
            </button>
            <IconButton
              icon="trash"
              label={`Delete version ${n + 1}`}
              data-n={n}
              onClick={() => onDelete(n)}
              look="over"
              className="tw:absolute tw:top-6 tw:right-6 tw:p-4! tw:opacity-0 tw:group-focus-within:opacity-100 tw:group-hover:opacity-100 tw:[@media(hover:none)]:opacity-100"
            />
            <small className="tw:mt-5 tw:block tw:truncate tw:text-sm tw:text-dim">Version {n + 1}</small>
          </div>
        ))}
      </div>
    </div>
  );
}
