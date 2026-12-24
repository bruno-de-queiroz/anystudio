import type { ButtonHTMLAttributes, ReactNode } from 'react';
import { Icon, type DataProps } from '../atoms';

export interface AddTileProps extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'onClick'>, DataProps {
  label: string;
  children?: ReactNode;
  onClick: () => void;
}

/** The dashed button that adds one more. With no text it is a plus. */
export function AddTile({ label, children, onClick, ...rest }: AddTileProps) {
  return (
    <div>
      <button
        type="button"
        className="tw:grid tw:aspect-16/10 tw:w-full tw:cursor-pointer tw:place-items-center tw:rounded-md tw:border tw:border-dashed tw:border-line tw:bg-(color:--thumb,transparent) tw:p-2 tw:text-dim tw:hover:bg-hover tw:in-data-[slot=picker]:text-xs tw:in-data-[slot=picker]:hover:bg-line"
        title={children ? undefined : 'Add'}
        aria-label={children ? undefined : label}
        onClick={onClick}
        {...rest}
      >
        {children ?? <Icon name="plus" />}
      </button>
    </div>
  );
}
