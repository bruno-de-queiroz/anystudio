import type { ReactNode } from 'react';
import { cx, IconButton, type DataProps } from '../atoms';
import { ReferenceItem, SectionHeader, type Reference } from '../molecules';
import { AssetGrid } from './AssetGrid';

export interface ReferenceListProps extends DataProps {
  title: string;
  place?: string;
  small?: boolean;
  items: Reference[];
  adding?: boolean;
  onToggleAdd?: () => void;
  picker?: ReactNode;
  onOpen: (id: string) => void;
  onRemove?: (id: string) => void;
  onState?: (id: string, stateId: string) => void;
  onHow?: (id: string, how: string) => void;
}

export function ReferenceList({ title, place, small, items, adding, onToggleAdd, picker, onOpen, onRemove, onState, onHow, ...rest }: ReferenceListProps) {
  const list = items.map((r) => (
    <ReferenceItem
      key={r.id}
      item={r}
      place={place}
      onOpen={() => onOpen(r.id)}
      onRemove={onRemove && (() => onRemove(r.id))}
      onState={onState && ((s) => onState(r.id, s))}
      onHow={onHow && ((h) => onHow(r.id, h))}
    />
  ));
  return (
    <div className="tw:mb-14" data-slot="section" {...rest}>
      <SectionHeader title={title} className="tw:mb-2! tw:min-h-30 tw:items-center!">
        {onToggleAdd && (
          <IconButton
            icon={adding ? 'x' : 'plus'}
            label={adding ? 'Close' : `Add to ${title}`}
            aria-expanded={adding}
            onClick={onToggleAdd}
            className="tw:p-6!"
          />
        )}
      </SectionHeader>
      {adding && picker}
      {items.length > 0 && (
        <AssetGrid className={cx('tw:mt-2!', small ? 'tw:grid-cols-[repeat(auto-fill,84px)]! tw:gap-10!' : 'tw:grid-cols-[repeat(auto-fill,minmax(150px,1fr))]! tw:gap-x-12! tw:gap-y-14!')}>
          {list}
        </AssetGrid>
      )}
    </div>
  );
}
