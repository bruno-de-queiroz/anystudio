import { useState, type ReactNode } from 'react';
import { Tabs, type DataProps, type Tab } from '../atoms';
import { ROLES, type Place, type RoleId } from '../../model';
import { useSelection, useSelectionActions } from '../../state';
import { NoteFields, type NoteChanged } from './NoteFields';

export interface NotesPanelProps extends DataProps {
  at: Place;
  label: string;
  extra?: { tabs: Tab[]; content: Record<string, ReactNode> };
  director?: ReactNode;
  preview?: (tab: string) => ReactNode;
  footer?: ReactNode;
  tab?: string;
  onTab?: (tab: string) => void;
  onChanged?: NoteChanged;
  className?: string;
}

export function NotesPanel({ at, label, extra, director, preview, footer, tab, onTab, onChanged, className, ...rest }: NotesPanelProps) {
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
        look="side"
        label={label}
        value={open}
        onChange={choose}
        tabs={[
          ...Object.entries(ROLES).map(([id, r]) => ({ id, label: r.n, props: { 'data-role': id } })),
          ...(extra?.tabs ?? []),
        ]}
      />
      {preview?.(open)}
      {role === 'director' && director ? director : role ? <NoteFields at={at} role={role} onChanged={onChanged} /> : extra?.content[open]}
      {footer}
    </section>
  );
}
