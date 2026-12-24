import { useState, type ReactNode } from 'react';
import { Tabs, type DataProps, type Tab } from '../atoms';
import { ROLES, type Place, type RoleId } from '../../model';
import { useSelection, useSelectionActions } from '../../state';
import { NoteFields } from './NoteFields';

const TIPS: Record<Place['level'], string> = {
  film: 'Applies to every scene unless a scene changes it.',
  scene: 'Applies to every frame in this scene.',
  frame: 'Empty fields follow the scene or the film.',
};

export interface NotesPanelProps extends DataProps {
  at: Place;
  look?: 'column' | 'side';
  label: string;
  extra?: { tabs: Tab[]; content: Record<string, ReactNode> };
  director?: ReactNode;
  preview?: (tab: string) => ReactNode;
  footer?: ReactNode;
  tab?: string;
  onTab?: (tab: string) => void;
  className?: string;
}

export function NotesPanel({ at, look = 'column', label, extra, director, preview, footer, tab, onTab, className, ...rest }: NotesPanelProps) {
  const isRole = (id: string): id is RoleId => id in ROLES;
  const last = useSelection((s) => s.role ?? 'director');
  const { setRole } = useSelectionActions();
  const [other, setOther] = useState<string>();
  const open = tab ?? other ?? last;
  const choose = (id: string) => {
    if (isRole(id)) setRole(id);
    if (onTab) onTab(id);
    else setOther(isRole(id) ? undefined : id);
  };
  const role = isRole(open) ? open : undefined;
  return (
    <section className={className} {...rest}>
      <Tabs
        look={look === 'column' ? 'sheet' : look}
        label={label}
        value={open}
        onChange={choose}
        tabs={[
          ...Object.entries(ROLES).map(([id, r]) => ({ id, label: r.n, props: { 'data-role': id } })),
          ...(extra?.tabs ?? []),
        ]}
      />
      {preview?.(open)}
      {role ? (
        <>
          {role === 'director' && director ? (
            director
          ) : (
            <>
              <small className="tw:mb-10 tw:block tw:text-xs tw:text-dim">
                {TIPS[at.level]}
                {role === 'director' ? ' These notes guide the other roles and are not sent to H3.' : ''}
              </small>
              <NoteFields at={at} role={role} className={look === 'column' ? 'tw:grid tw:grid-cols-2 tw:items-start tw:gap-x-12' : undefined} />
            </>
          )}
        </>
      ) : (
        extra?.content[open]
      )}
      {footer}
    </section>
  );
}
