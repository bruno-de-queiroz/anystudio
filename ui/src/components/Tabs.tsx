import type { ButtonHTMLAttributes, KeyboardEvent, ReactNode } from 'react';
import { cx } from './cx';
import { Icon } from './Icon';
import type { IconName } from './icons';

export interface Tab {
  id: string;
  label: string;
  icon?: IconName;
  /** data-* hooks and the like. */
  props?: ButtonHTMLAttributes<HTMLButtonElement> & Record<`data-${string}`, string>;
}

export interface TabsProps {
  label: string;
  tabs: Tab[];
  value: string;
  onChange: (id: string) => void;
  /** rt: the roles beside a frame. ct: the views of a frame. ct vt: inside a dialog. */
  look?: 'rt' | 'ct' | 'ct vt';
  children?: ReactNode;
}

export function Tabs({ label, tabs, value, onChange, look = 'ct', children }: TabsProps) {
  const arrows = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
    const buttons = [...e.currentTarget.querySelectorAll<HTMLButtonElement>('[role=tab]')];
    const at = buttons.indexOf(e.target as HTMLButtonElement);
    if (at < 0) return;
    e.preventDefault();
    // the old scripts move between tabs too; without this they would move a second step
    e.stopPropagation();
    const next = buttons[(at + (e.key === 'ArrowRight' ? 1 : buttons.length - 1)) % buttons.length]!;
    next.focus();
    next.click();
  };
  return (
    <div className={look} role="tablist" aria-label={label} onKeyDown={arrows}>
      {tabs.map((t) => (
        <button
          key={t.id}
          type="button"
          role="tab"
          className={cx(t.icon && 'it', t.id === value && 'on')}
          aria-selected={t.id === value}
          onClick={() => onChange(t.id)}
          {...t.props}
        >
          {t.icon && <Icon name={t.icon} />}
          {t.label}
        </button>
      ))}
      {children}
    </div>
  );
}
