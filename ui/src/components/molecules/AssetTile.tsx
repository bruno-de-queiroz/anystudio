import type { ButtonHTMLAttributes, ReactNode } from 'react';
import { Badge, cx, IconButton, Thumb, WARNED, Warning, type DataProps, type IconName } from '../atoms';
import { NoteButton, type NoteButtonProps } from './NoteButton';

export interface TileInfo {
  id: string;
  name: string;
  image?: string;
  sheet?: boolean;
  sound?: boolean;
  notes?: string[];
  warning?: string;
  busy?: ReactNode;
}

export interface AssetTileProps extends DataProps {
  asset: TileInfo;
  on?: boolean;
  mark?: string;
  disabled?: boolean;
  title?: string;
  onPick?: () => void;
  corner?: { icon: IconName; label: string; tip?: string; onClick: () => void; props?: DataProps };
  note?: NoteButtonProps;
  props?: ButtonHTMLAttributes<HTMLButtonElement> & DataProps;
  children?: ReactNode;
  className?: string;
}

export function AssetTile({ asset, on, mark = on ? 'In' : undefined, disabled, title, onPick, corner, note, props, children, className, ...rest }: AssetTileProps) {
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
        {mark && <Badge className="tw:absolute tw:top-9 tw:left-9">{mark}</Badge>}
        <Thumb image={asset.image} sheet={asset.sheet} sound={asset.sound} className={cx(on && 'tw:outline-2 tw:outline-offset-1 tw:outline-acc', asset.warning && WARNED)} />
        {asset.name && <small className={cx(line, 'tw:mt-3')}>{asset.name}</small>}
        {asset.notes?.map((n) => (
          <small key={n} className={cx(line, 'tw:mt-3 tw:text-dim')}>
            {n}
          </small>
        ))}
      </button>
      {asset.warning && <Warning text={asset.warning} />}
      {asset.busy}
      {note && (
        <div className="tw:pointer-events-none tw:absolute tw:inset-x-0 tw:top-0 tw:flex tw:aspect-16/10 tw:items-end tw:justify-end tw:p-3" data-thumb="">
          <span className="tw:pointer-events-auto">
            <NoteButton {...note} />
          </span>
        </div>
      )}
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
