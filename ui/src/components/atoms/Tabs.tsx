import { Tabs as Base, TabsList, TabsTab } from '@ui-sdk/react/tabs';
import type { ReactNode } from 'react';
import { cx } from './cx';
import type { DataProps } from './data';
import { Icon } from './Icon';
import type { IconName } from './icons';

export interface Tab {
  id: string;
  label: string;
  icon?: IconName;
  /** data-* hooks. */
  props?: DataProps;
}

export interface TabsProps extends DataProps {
  label: string;
  tabs: Tab[];
  value: string;
  onChange: (id: string) => void;
  /** column: at the top of a sheet column. sheet: stretched over a column of the film or a scene. side: the roles beside a frame. plain: inside a dialog. */
  look?: 'column' | 'sheet' | 'side' | 'plain';
  children?: ReactNode;
}

const LISTS = {
  column: 'tw:-mx-16 tw:-mt-14 tw:mb-12 tw:flex tw:gap-2 tw:border-b tw:border-line tw:px-10',
  sheet: 'tw:sticky tw:top-0 tw:z-3 tw:-mt-16 tw:mb-14 tw:flex tw:border-b tw:border-line tw:bg-bg tw:max-[900px]:static',
  side: 'tw:sticky tw:-top-16 tw:z-3 tw:-mx-16 tw:-mt-16 tw:mb-14 tw:flex tw:border-b tw:border-line tw:bg-bg',
  plain: 'tw:mb-12 tw:flex tw:flex-none tw:gap-2 tw:border-b tw:border-line',
};

export function Tabs({ label, tabs, value, onChange, look = 'column', children, ...rest }: TabsProps) {
  return (
    <Base value={value} onValueChange={(v) => v !== null && onChange(v as string)} activation="automatic">
      <TabsList
        className={LISTS[look]}
        aria-label={label}
        // the old scripts move between tabs too; without this they would move a second step
        onKeyDown={(e) => (e.key === 'ArrowLeft' || e.key === 'ArrowRight') && e.stopPropagation()}
        {...rest}
      >
        {tabs.map((t) => (
          <TabsTab
            key={t.id}
            value={t.id}
            className={cx(
              'tw:cursor-pointer tw:rounded-none tw:border-0 tw:border-b-2 tw:border-transparent tw:bg-transparent tw:text-dim tw:hover:bg-transparent tw:hover:text-ink tw:data-selected:border-acc tw:data-selected:text-ink',
              look === 'side' || look === 'sheet' ? 'tw:flex-1 tw:px-2 tw:py-13' : 'tw:px-10 tw:py-12',
              t.icon && 'tw:inline-flex tw:items-center tw:gap-8',
            )}
            {...t.props}
          >
            {t.icon && <Icon name={t.icon} />}
            {t.label}
          </TabsTab>
        ))}
        {children}
      </TabsList>
    </Base>
  );
}
