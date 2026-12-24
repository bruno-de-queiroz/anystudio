import { useState, type ReactNode } from 'react';
import { Tabs, type DataProps, type Tab } from '../atoms';
import { ROLES, type Place, type RoleId } from '../../model';
import { NoteFields } from './NoteFields';

const TIPS: Record<Place['level'], string> = {
  film: 'Applies to every scene unless a scene changes it.',
  scene: 'Applies to every frame in this scene.',
  frame: 'Empty fields follow the scene or the film.',
};

export interface NotesPanelProps extends DataProps {
  at: Place;
  /** The Tabs look: column at the top of a sheet, side beside a frame. */
  look?: 'column' | 'side';
  label: string;
  /** Shown beside the roles, e.g. the clip of a frame, with what it shows. */
  extra?: { tabs: Tab[]; content: Record<string, ReactNode> };
  /** What the director shows instead of the director's note fields. */
  director?: ReactNode;
  /** Under the tabs, for the tab that is open. */
  preview?: (tab: string) => ReactNode;
  /** Under the content. */
  footer?: ReactNode;
  /** Open tab, when the caller keeps it. */
  tab?: string;
  onTab?: (tab: string) => void;
  className?: string;
}

/** The notes of the four roles and what else is beside them. One panel for the film, a scene and a frame. */
export function NotesPanel({ at, look = 'column', label, extra, director, preview, footer, tab, onTab, className, ...rest }: NotesPanelProps) {
  const [own, setOwn] = useState('director');
  const open = tab ?? own;
  const choose = (id: string) => (onTab ? onTab(id) : setOwn(id));
  const isRole = (id: string): id is RoleId => id in ROLES;
  const role = isRole(open) ? open : undefined;
  return (
    <section className={className} {...rest}>
      <Tabs
        look={look}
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
              <NoteFields at={at} role={role} />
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
