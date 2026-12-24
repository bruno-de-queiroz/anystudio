import type { DataProps } from '../atoms';
import { PictureStrip } from './PictureStrip';

export interface VersionStripProps extends DataProps {
  images: (string | undefined)[];
  current: number;
  onUse: (index: number) => void;
  onDelete: (index: number) => void;
}

export function VersionStrip({ images, current, onUse, onDelete, ...rest }: VersionStripProps) {
  const there = images.flatMap((src, n) => (src ? [{ src, n }] : []));
  if (there.length < 2) return null;
  return (
    <PictureStrip
      title="Versions"
      items={there.map(({ src, n }) => ({ src, label: `Version ${n + 1}` }))}
      current={there.findIndex((x) => x.n === current)}
      lockCurrent
      onPick={(k) => onUse(there[k]!.n)}
      pickName={(k) => `Use version ${there[k]!.n + 1}`}
      remove={(k) => ({ icon: 'trash', label: `Delete version ${there[k]!.n + 1}`, run: () => onDelete(there[k]!.n) })}
      {...rest}
    />
  );
}
