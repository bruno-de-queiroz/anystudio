import type { DataProps } from '../atoms';
import { PictureStrip } from './PictureStrip';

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
    <PictureStrip
      title="Versions"
      items={images.map((src, n) => ({ src, label: `Version ${n + 1}` }))}
      current={current}
      lockCurrent
      onPick={onUse}
      pickName={(n) => `Use version ${n + 1}`}
      remove={(n) => ({ icon: 'trash', label: `Delete version ${n + 1}`, run: () => onDelete(n) })}
      {...rest}
    />
  );
}
