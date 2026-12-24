import type { ButtonHTMLAttributes, ReactNode } from 'react';
import { Badge, cx, IconButton, Thumb, type DataProps, type IconName } from '../atoms';

export interface TileInfo {
  id: string;
  name: string;
  image?: string;
  sheet?: boolean;
  sound?: boolean;
  /** Small dim lines under the name. */
  notes?: string[];
}

export interface AssetTileProps extends DataProps {
  asset: TileInfo;
  /** In use: a mark "In" and a line around the picture. */
  on?: boolean;
  disabled?: boolean;
  title?: string;
  onPick?: () => void;
  /** The small button in the corner. */
  corner?: { icon: IconName; label: string; tip?: string; onClick: () => void; props?: DataProps };
  /** On the tile's button. */
  props?: ButtonHTMLAttributes<HTMLButtonElement> & DataProps;
  /** Fields under the tile: how to use it, the state. */
  children?: ReactNode;
  className?: string;
}

export function AssetTile({ asset, on, disabled, title, onPick, corner, props, children, className, ...rest }: AssetTileProps) {
  // a long name takes a second line where the tiles stand in a section
  const line = 'tw:block tw:overflow-hidden tw:text-xs tw:text-ellipsis tw:whitespace-nowrap tw:in-data-[slot=section]:leading-[1.3] tw:in-data-[slot=section]:wrap-break-word tw:in-data-[slot=section]:whitespace-normal';
  return (
    <div className={cx('tw:group tw:relative tw:min-w-0', className)} {...rest}>
      <button
        type="button"
        className="tw:relative tw:-m-4 tw:block tw:w-[calc(100%+8px)] tw:cursor-pointer tw:rounded-md tw:border-0 tw:bg-transparent tw:p-4 tw:text-left tw:hover:bg-field tw:disabled:pointer-events-none tw:disabled:opacity-45"
        aria-pressed={on}
        disabled={disabled}
        title={title}
        onClick={onPick}
        {...props}
      >
        {on && <Badge className="tw:absolute tw:top-9 tw:left-9">In</Badge>}
        <Thumb image={asset.image} sheet={asset.sheet} sound={asset.sound} className={cx(on && 'tw:outline-2 tw:outline-offset-1 tw:outline-acc')} />
        <small className={cx(line, 'tw:mt-3')}>{asset.name}</small>
        {asset.notes?.map((n) => (
          <small key={n} className={cx(line, 'tw:mt-3 tw:text-dim')}>
            {n}
          </small>
        ))}
      </button>
      {children}
      {corner && (
        <IconButton
          icon={corner.icon}
          label={corner.label}
          tip={corner.tip}
          onClick={corner.onClick}
          look="over"
          className="tw:absolute tw:top-3 tw:right-3 tw:bg-shade-soft! tw:opacity-0 tw:group-hover:opacity-100 tw:focus:opacity-100"
          {...corner.props}
        />
      )}
    </div>
  );
}
