import { memo } from 'react';
import type { DataProps } from '../atoms';
import { holderOf, inheritedNote, NOTE_LIMIT, noteChange, noteOf, ROLES, type Place, type RoleId } from '../../model';
import { NoteField } from '../molecules';
import { useFilm, useFilmActions, useFilmStore } from '../../state';

const NoteRow = memo(function NoteRow({ at, role, field, label }: { at: Place; role: RoleId; field: string; label: string }) {
  const film = useFilmActions();
  const store = useFilmStore();
  const value = useFilm((s) => noteOf(holderOf(s.project, at), role, field));
  const from = useFilm((s) => inheritedNote(s.project, at, role, field)?.from);
  const text = useFilm((s) => inheritedNote(s.project, at, role, field)?.text);
  const write = (next: string) => {
    const now = holderOf(store.get().project, at);
    if (!now) return;
    const change = noteChange(now, role, field, next);
    const options = { merge: `note:${at.level}:${at.level === 'film' ? '' : at.id}:${role}:${field}` };
    if (at.level === 'film') film.editFilm(change, options);
    else if (at.level === 'scene') film.editScene(at.id, change, options);
    else film.editFrame(at.id, change, options);
  };
  return (
    <NoteField
      name={field}
      script={field === 'head'}
      label={label}
      value={value}
      limit={NOTE_LIMIT[at.level]}
      inheritedFrom={from}
      inheritedText={text}
      onChange={write}
      onDone={film.endStep}
    />
  );
});

export function NoteFields({ at, role, className, ...rest }: { at: Place; role: RoleId; className?: string } & DataProps) {
  return (
    <div className={className} {...rest}>
      {ROLES[role][at.level].map(([field, label]) => (
        <NoteRow key={field} at={at} role={role} field={field} label={label} />
      ))}
    </div>
  );
}
