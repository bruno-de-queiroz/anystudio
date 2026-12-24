import type { ReactNode } from 'react';
import { IconButton, type DataProps } from '../atoms';
import { AddTile, ReferenceItem, SectionHeader, type Reference } from '../molecules';
import { AssetGrid } from './AssetGrid';

export interface ReferenceListProps extends DataProps {
  title: string;
  items: Reference[];
  adding: boolean;
  onToggleAdd: () => void;
  picker?: ReactNode;
  onOpen: (id: string) => void;
  onRemove: (id: string) => void;
  onState?: (id: string, stateId: string) => void;
  onHow?: (id: string, how: string) => void;
  look?: 'list' | 'tiles';
}

export function ReferenceList({ title, items, adding, onToggleAdd, picker, onOpen, onRemove, onState, onHow, look = 'list', ...rest }: ReferenceListProps) {
  const tiles = look === 'tiles';
  const list = items.map((r) => (
    <ReferenceItem
      key={r.id}
      item={r}
      plain={tiles}
      onOpen={() => onOpen(r.id)}
      onRemove={() => onRemove(r.id)}
      onState={onState && ((s) => onState(r.id, s))}
      onHow={onHow && ((h) => onHow(r.id, h))}
    />
  ));
  if (tiles)
    return (
      <div className="tw:mb-18 tw:min-w-0" data-slot="section" {...rest}>
        <SectionHeader title={title} className="tw:mb-6!" />
        {adding && picker}
        <AssetGrid className="tw:grid-cols-[repeat(auto-fill,minmax(76px,1fr))]!">
          {list}
          <AddTile label={`Add to ${title}`} aria-expanded={adding} onClick={onToggleAdd} />
        </AssetGrid>
      </div>
    );
  return (
    <div className="tw:mb-14" data-slot="section" {...rest}>
      <SectionHeader title={title} className="tw:mb-2! tw:min-h-30 tw:items-center!">
        <IconButton
          icon={adding ? 'x' : 'plus'}
          label={adding ? 'Close' : `Add to ${title}`}
          aria-expanded={adding}
          onClick={onToggleAdd}
          className="tw:p-6!"
        />
      </SectionHeader>
      {adding && picker}
      {items.length > 0 && (
        <AssetGrid className="tw:mt-2! tw:grid-cols-[repeat(auto-fill,minmax(150px,1fr))]! tw:gap-x-12! tw:gap-y-14!">
          {list}
        </AssetGrid>
      )}
    </div>
  );
}
