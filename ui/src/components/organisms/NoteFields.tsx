import { memo, useRef } from 'react';
import type { DataProps } from '../atoms';
import { changeHolder, holderOf, inheritedNote, NOTE_LIMIT, noteChange, noteOf, ROLES, type Place, type Project, type RoleId } from '../../model';
import { NoteField } from '../molecules';
import { useFilm, useFilmActions, useFilmStore } from '../../state';

/** Gets the project as it would be with the note from before. */
export type NoteChanged = (before: Project) => void;

const NoteRow = memo(function NoteRow({ at, role, field, label, onChanged }: { at: Place; role: RoleId; field: string; label: string; onChanged?: NoteChanged }) {
  const was = useRef<string>(undefined);
  const film = useFilmActions();
  const store = useFilmStore();
  const value = useFilm((s) => noteOf(holderOf(s.project, at), role, field));
  const from = useFilm((s) => inheritedNote(s.project, at, role, field)?.from);
  const text = useFilm((s) => inheritedNote(s.project, at, role, field)?.text);
  const write = (next: string) => {
    const now = holderOf(store.get().project, at);
    if (!now) return;
    was.current ??= noteOf(now, role, field);
    const change = noteChange(now, role, field, next);
    const options = { merge: `note:${at.level}:${at.level === 'film' ? '' : at.id}:${role}:${field}` };
    if (at.level === 'film') film.editFilm(change, options);
    else if (at.level === 'scene') film.editScene(at.id, change, options);
    else film.editFrame(at.id, change, options);
  };
  const done = () => {
    film.endStep();
    const { project } = store.get();
    const now = holderOf(project, at);
    const text = was.current;
    was.current = undefined;
    if (!now || text === undefined || text === noteOf(now, role, field)) return;
    onChanged?.(changeHolder(project, at, (h) => ({ ...h, ...noteChange(h, role, field, text) })));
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
      onDone={done}
    />
  );
});

export function NoteFields({ at, role, onChanged, className, ...rest }: { at: Place; role: RoleId; onChanged?: NoteChanged; className?: string } & DataProps) {
  return (
    <div className={className} {...rest}>
      {ROLES[role][at.level].map(([field, label]) => (
        <NoteRow key={field} at={at} role={role} field={field} label={label} onChanged={onChanged} />
      ))}
    </div>
  );
}
