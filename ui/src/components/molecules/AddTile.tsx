import type { ButtonHTMLAttributes, ReactNode } from 'react';
import { cx, Icon, type DataProps } from '../atoms';

export interface AddTileProps extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'onClick'>, DataProps {
  label: string;
  children?: ReactNode;
  onClick: () => void;
}

export function AddTile({ label, children, onClick, className = 'tw:aspect-16/10 tw:w-full', ...rest }: AddTileProps) {
  return (
    <div className="tw:flex-none">
      <button
        type="button"
        className={cx('tw:grid tw:cursor-pointer tw:place-items-center tw:rounded-md tw:border tw:border-dashed tw:border-line tw:bg-(color:--thumb,transparent) tw:p-2 tw:text-dim tw:hover:bg-hover tw:in-data-[slot=picker]:text-xs tw:in-data-[slot=picker]:hover:bg-line tw:disabled:pointer-events-none tw:disabled:opacity-45', className)}
        title={children ? undefined : label}
        aria-label={children ? undefined : label}
        onClick={onClick}
        {...rest}
      >
        {children ?? <Icon name="plus" />}
      </button>
    </div>
  );
}
