import { memo } from 'react';
import type { DataProps } from '../atoms';
import { holderOf, inheritedNote, NOTE_LIMIT, noteOf, ROLES, withNote, type Place, type RoleId } from '../../model';
import { NoteField } from '../molecules';
import { useFilm, useFilmActions, useFilmStore } from '../../state';

/** One note: it reads its own text and what it follows, and writes as the field is typed. Other notes do not draw. */
const NoteRow = memo(function NoteRow({ at, role, field, label }: { at: Place; role: RoleId; field: string; label: string }) {
  const film = useFilmActions();
  const store = useFilmStore();
  const value = useFilm((s) => noteOf(holderOf(s.project, at), role, field));
  const from = useFilm((s) => inheritedNote(s.project, at, role, field)?.from);
  const text = useFilm((s) => inheritedNote(s.project, at, role, field)?.text);
  const write = (next: string) => {
    const now = holderOf(store.get().project, at);
    if (!now) return;
    const d = withNote(now, role, field, next).d;
    const options = { merge: `note:${at.level}:${at.level === 'film' ? '' : at.id}:${role}:${field}` };
    if (at.level === 'film') film.editFilm({ d }, options);
    else if (at.level === 'scene') film.editScene(at.id, { d }, options);
    else film.editFrame(at.id, { d }, options);
  };
  return (
    <NoteField
      name={field}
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

/** The notes of one department for a film, a scene or a frame: the fields the roles table gives for its level. */
export function NoteFields({ at, role, ...rest }: { at: Place; role: RoleId } & DataProps) {
  return (
    <div {...rest}>
      {ROLES[role][at.level].map(([field, label]) => (
        <NoteRow key={field} at={at} role={role} field={field} label={label} />
      ))}
    </div>
  );
}
