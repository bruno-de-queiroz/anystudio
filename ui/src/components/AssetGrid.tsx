import type { ButtonHTMLAttributes, ReactNode } from 'react';
import type { Data } from './AssetTile';
import { Icon } from './Icon';

/** The dashed button that adds one more. With no text it is a plus. */
export function AddTile({ label, children, onClick, props }: {
  label: string;
  children?: ReactNode;
  onClick: () => void;
  props?: ButtonHTMLAttributes<HTMLButtonElement> & Data;
}) {
  return (
    <div>
      <button type="button" className="plus" title={children ? undefined : 'Add'} aria-label={children ? undefined : label} onClick={onClick} {...props}>
        {children ?? <Icon name="plus" />}
      </button>
    </div>
  );
}

/** Tiles in rows. */
export function AssetGrid({ children, empty }: { children?: ReactNode; empty?: string }) {
  return (
    <div className="rf">
      {children}
      {empty ? (
        <p className="dim" style={{ gridColumn: '1/-1' }}>
          {empty}
        </p>
      ) : null}
    </div>
  );
}
