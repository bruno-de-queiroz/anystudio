import { IconButton } from './IconButton';
import { SectionHeader } from './SectionHeader';

export interface VersionStripProps {
  images: string[];
  /** The one in use. */
  current: number;
  onUse: (index: number) => void;
  onDelete: (index: number) => void;
}

/** The former versions of an asset. With one version there is nothing to choose, so nothing shows. */
export function VersionStrip({ images, current, onUse, onDelete }: VersionStripProps) {
  if (images.length < 2) return null;
  return (
    <div className="vst">
      <SectionHeader title="Versions" />
      <div className="vsr">
        {images.map((src, n) => (
          <div className="vsi" key={`${n}:${src}`}>
            <button
              type="button"
              className={n === current ? 'on' : undefined}
              aria-pressed={n === current}
              aria-label={`Use version ${n + 1}`}
              disabled={n === current}
              data-n={n}
              onClick={() => onUse(n)}
            >
              <img src={src} alt="" />
            </button>
            <IconButton icon="trash" label={`Delete version ${n + 1}`} data-n={n} onClick={() => onDelete(n)} />
            <small className="dim">Version {n + 1}</small>
          </div>
        ))}
      </div>
    </div>
  );
}
