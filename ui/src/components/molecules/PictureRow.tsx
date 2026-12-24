import type { ReactNode } from 'react';
import { IconButton, type DataProps } from '../atoms';

export interface PictureRowProps {
  picture: ReactNode;
  label: string;
  onOpen: () => void;
  open?: DataProps;
  remove?: { label: string; onClick: () => void; props?: DataProps };
  children?: ReactNode;
}

export function PictureRow({ picture, label, onOpen, open, remove, children }: PictureRowProps) {
  return (
    <div className="tw:mt-6 tw:grid tw:grid-cols-[minmax(110px,42%)_minmax(0,1fr)] tw:items-start tw:gap-12">
      <div className="tw:relative">
        <button
          type="button"
          className="tw:relative tw:block tw:aspect-(--ar,1.75) tw:w-full tw:cursor-pointer tw:overflow-hidden tw:rounded-md tw:border-0 tw:bg-picture tw:p-0"
          aria-label={label}
          title={label}
          onClick={onOpen}
          {...open}
        >
          {picture}
        </button>
        {remove && <IconButton icon="x" look="over" label={remove.label} tip="Remove" className="tw:absolute tw:top-3 tw:right-3" onClick={remove.onClick} {...remove.props} />}
      </div>
      <div className="tw:grid tw:gap-2 tw:text-sm">{children}</div>
    </div>
  );
}
