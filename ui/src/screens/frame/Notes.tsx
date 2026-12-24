/* The third column: the notes of the four roles, and the clip. */
import { memo, useState } from 'react';
import { Button, NumberField, Tabs, TextAreaField } from '../../components';
import { useMake } from '../../make';
import { NOTE_LIMIT, ROLES, type RoleId } from '../../model';
import { useFilm, useFilmActions, useOverlayActions } from '../../state';
import { ClipTab } from './ClipTab';
import { frameOf, useEditFrame, useF } from './data';
import { H3Receives } from './H3Receives';

const TEXT_LIMIT = 300;

export const Notes = memo(function Notes({ id }: { id: number }) {
  const [tab, setTab] = useState<RoleId | 'clip'>('director');
  const make = useMake();
  const { fail } = useOverlayActions();
  return (
    <>
      <Tabs
        look="side"
        label="Notes and clip"
        value={tab}
        onChange={(t) => setTab(t as RoleId | 'clip')}
        tabs={[
          ...Object.entries(ROLES).map(([k, r]) => ({ id: k, label: r.n, props: { 'data-role': k } })),
          { id: 'clip', label: 'Clip', props: { 'data-a': 'clipT' } },
        ]}
      />
      {tab !== 'clip' && (
        <Button
          icon="play"
          className="tw:mb-12"
          title="Make a draft of this frame alone"
          data-a="preview"
          onClick={() => {
            setTab('clip');
            make.preview(id).catch(fail);
          }}
        >
          Preview this frame
        </Button>
      )}
      {tab === 'clip' ? <ClipTab id={id} /> : tab === 'director' ? <Director id={id} /> : <RoleNotes key={tab} id={id} role={tab} />}
      <H3Receives id={id} />
    </>
  );
});

function Director({ id }: { id: number }) {
  const script = useF(id, (f) => f.script ?? '') ?? '';
  const action = useF(id, (f) => f.action ?? '') ?? '';
  const dur = useF(id, (f) => f.dur ?? 3) ?? 3;
  const edit = useEditFrame(id);
  const film = useFilmActions();
  return (
    <div className="tw:grid tw:gap-13">
      <TextAreaField label="Script" counter maxLength={TEXT_LIMIT} value={script} className="tw:font-mono tw:text-sm!" onChange={(v) => edit(() => ({ script: v }), 'script')} onBlur={film.endStep} data-dir="script" />
      <TextAreaField label="Action" counter maxLength={TEXT_LIMIT} value={action} placeholder="What happens during this shot" onChange={(v) => edit(() => ({ action: v }), 'action')} onBlur={film.endStep} data-dir="action" />
      <NumberField label="Duration" unit="in seconds" min={0.5} max={60} step={0.5} value={dur} onChange={(v) => v !== '' && v >= 0.5 && edit(() => ({ dur: v }), 'dur')} onBlur={film.endStep} data-dir="dur" />
    </div>
  );
}

function RoleNotes({ id, role }: { id: number; role: RoleId }) {
  return (
    <>
      <small className="tw:mb-10 tw:block tw:text-xs tw:text-dim">Empty fields follow the scene or the film.</small>
      <div className="tw:grid tw:gap-13">
        {ROLES[role].frame.map(([key, label]) => (
          <Note key={key} id={id} role={role} field={key} label={label} />
        ))}
      </div>
    </>
  );
}

const Note = memo(function Note({ id, role, field, label }: { id: number; role: RoleId; field: string; label: string }) {
  const own = useF(id, (f) => f.d?.[role]?.[field] ?? '') ?? '';
  // what counts while this is empty
  const above = useFilm((s) => {
    const sc = frameOf(s.project, id)?.sc;
    const scene = s.project.scenes.find((x) => x.id === sc) as { d?: Partial<Record<RoleId, Record<string, string>>> } | undefined;
    const fromScene = scene?.d?.[role]?.[field];
    if (fromScene) return `From the scene: ${fromScene}`;
    const film = (s.project.film as Partial<Record<RoleId, Record<string, string>>>)[role]?.[field];
    return film ? `From the film: ${film}` : '';
  });
  const edit = useEditFrame(id);
  const film = useFilmActions();
  const set = (v: string, merge?: string) =>
    edit((f) => {
      const { [field]: _, ...rest } = f.d?.[role] ?? {};
      return { d: { ...f.d, [role]: v ? { ...rest, [field]: v } : rest } };
    }, merge);
  return (
    <div>
      {own && above && (
        <Button variant="link" className="tw:float-right tw:ml-10" onClick={() => set('')} data-reset={field}>
          {above.startsWith('From the scene') ? "Use the scene's note" : "Use the film's note"}
        </Button>
      )}
      <TextAreaField label={label} counter maxLength={NOTE_LIMIT.frame} value={own} placeholder={above} onChange={(v) => set(v, `${role}:${field}`)} onBlur={film.endStep} data-n={field} />
    </div>
  );
});
