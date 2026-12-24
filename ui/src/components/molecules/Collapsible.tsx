import { useState, type ReactNode } from 'react';
import { cx, Icon, type DataProps } from '../atoms';

export interface CollapsibleProps extends DataProps {
  label: string;
  note?: ReactNode;
  className?: string;
  children: ReactNode;
}

export function Collapsible({ label, note, className, children, ...rest }: CollapsibleProps) {
  const [open, setOpen] = useState(false);
  return (
    <details className={className} onToggle={(e) => setOpen(e.currentTarget.open)} {...rest}>
      <summary className="tw:flex tw:w-fit tw:max-w-full tw:cursor-pointer tw:list-none tw:items-center tw:gap-6 tw:text-ink">
        <Icon name="right" className={cx('tw:size-14', open && 'tw:rotate-90')} />
        <span className="tw:flex-none">{label}</span>
        {note && <span className="tw:truncate tw:text-dim">{note}</span>}
      </summary>
      {open && <div className="tw:mt-8">{children}</div>}
    </details>
  );
}
