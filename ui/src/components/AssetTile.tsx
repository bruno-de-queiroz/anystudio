import type { ButtonHTMLAttributes, ReactNode } from 'react';
import { cx } from './cx';
import { IconButton } from './IconButton';
import type { IconName } from './icons';

export type Data = Record<`data-${string}`, string | number>;

/** The small picture of an asset. A character sheet shows its first face; a sound shows a wave. */
export function Thumb({ image, sheet, sound }: { image?: string; sheet?: boolean; sound?: boolean }) {
  if (sound)
    return (
      <span className="th">
        <svg viewBox="0 0 96 60">
          {[14, 30, 20, 40, 26, 44, 18, 34, 12].map((h, i) => (
            <rect key={i} x={13 + i * 8} y={30 - h / 2} width="4" height={h} rx="2" fill="currentColor" />
          ))}
        </svg>
      </span>
    );
  return <span className={cx('th', sheet && 'sheet')} style={image ? { backgroundImage: `url("${image}")` } : undefined} />;
}

export interface TileInfo {
  id: string;
  name: string;
  image?: string;
  sheet?: boolean;
  sound?: boolean;
  /** Small dim lines under the name. */
  notes?: string[];
}

export interface AssetTileProps {
  asset: TileInfo;
  /** In use: a mark "In" and a line around the picture. */
  on?: boolean;
  disabled?: boolean;
  title?: string;
  onPick?: () => void;
  /** The small button in the corner. */
  corner?: { icon: IconName; label: string; title?: string; onClick: () => void; props?: Data };
  props?: ButtonHTMLAttributes<HTMLButtonElement> & Data;
  /** Fields under the tile: how to use it, the state. */
  children?: ReactNode;
  className?: string;
}

export function AssetTile({ asset, on, disabled, title, onPick, corner, props, children, className }: AssetTileProps) {
  return (
    <div className={className}>
      <button
        type="button"
        className={cx('tile', on && 'on')}
        aria-pressed={on}
        disabled={disabled}
        title={title}
        onClick={onPick}
        {...props}
      >
        {on && <span className="ck">In</span>}
        <Thumb image={asset.image} sheet={asset.sheet} sound={asset.sound} />
        <small>{asset.name}</small>
        {asset.notes?.map((n) => (
          <small key={n} className="dim">
            {n}
          </small>
        ))}
      </button>
      {children}
      {corner && (
        <IconButton
          icon={corner.icon}
          label={corner.label}
          className="x"
          {...(corner.title && { title: corner.title })}
          onClick={corner.onClick}
          {...corner.props}
        />
      )}
    </div>
  );
}
