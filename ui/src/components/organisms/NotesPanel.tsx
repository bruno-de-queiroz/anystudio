import { useState } from 'react';
import { Tabs, type DataProps } from '../atoms';
import { DEPARTMENTS, departmentOf, NOTE_LIMIT, noteOf, withNote, type Dept, type Holder, type NoteLevel, type Project } from '../../model';
import { NoteField } from '../molecules';
import { useFilm, useFilmActions, useFilmStore } from '../../state';

/** Whose notes: the film, or one scene of it. */
export type NotesAt = { level: 'film' } | { level: 'scene'; id: number };

const TIPS: Record<NoteLevel, string> = {
  film: 'Applies to every scene unless a scene changes it.',
  scene: 'Applies to every frame in this scene.',
};

const holderAt = (p: Project, at: NotesAt): Holder | undefined =>
  at.level === 'film' ? p.film : p.scenes.find((s) => s.id === at.id);

/** The notes of a film or a scene, one department at a time. Each field saves as it is typed; leaving it is one undo step. */
export function NotesPanel({ at, className, ...rest }: { at: NotesAt; className?: string } & DataProps) {
  const film = useFilmActions();
  const store = useFilmStore();
  const [dept, setDept] = useState<Dept>('director');
  const own = useFilm((s) => holderAt(s.project, at));
  // a scene follows the film only, so the film's holder is all that it reads from above
  const above = useFilm((s) => (at.level === 'scene' ? s.project.film : undefined));
  const level = at.level;
  const id = at.level === 'scene' ? at.id : 0;

  const write = (key: string, text: string) => {
    const now = holderAt(store.get().project, at);
    if (!now) return;
    const d = withNote(now, dept, key, text).d;
    const options = { merge: `note:${level}:${id}:${dept}:${key}` };
    if (at.level === 'film') film.editFilm({ d }, options);
    else film.editScene(id, { d }, options);
  };

  const fields = level === 'film' ? departmentOf(dept).film : departmentOf(dept).scene;
  return (
    <section className={className} {...rest}>
      <Tabs
        label="Department"
        look="column"
        tabs={DEPARTMENTS.map((d) => ({ id: d.id, label: d.name, props: { 'data-dept': d.id } }))}
        value={dept}
        onChange={(id) => setDept(id as Dept)}
      />
      <small className="tw:mb-12 tw:block tw:text-xs tw:text-dim">
        {TIPS[level]}
        {dept === 'director' ? ' These notes guide the other roles and are not sent to H3.' : ''}
      </small>
      {fields.map((f) => {
        const up = above && noteOf(above, dept, f.key);
        return (
          <NoteField
            key={`${dept}.${f.key}`}
            name={f.key}
            label={f.label}
            value={noteOf(own, dept, f.key)}
            limit={NOTE_LIMIT[level]}
            inheritedFrom={up ? 'film' : undefined}
            inheritedText={up || undefined}
            onChange={(text) => write(f.key, text)}
            onDone={film.endStep}
          />
        );
      })}
    </section>
  );
}
