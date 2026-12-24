/* The third column: the notes of the four roles, and the clip. The panel is the one of the film and the scenes. */
import { memo, useState } from 'react';
import { Button, NumberField, TextAreaField } from '../../components';
import { NotesPanel } from '../../components/organisms';
import { useMake } from '../../make';
import { useFilmActions, useOverlayActions } from '../../state';
import { ClipTab } from './ClipTab';
import { useEditFrame, useF } from './data';
import { H3Receives } from './H3Receives';

const TEXT_LIMIT = 300;
const CLIP = [{ id: 'clip', label: 'Clip', props: { 'data-a': 'clipT' } }];

export const Notes = memo(function Notes({ id }: { id: number }) {
  const [tab, setTab] = useState('director');
  const make = useMake();
  const { fail } = useOverlayActions();
  return (
    <NotesPanel
      at={{ level: 'frame', id }}
      look="side"
      label="Notes and clip"
      tab={tab}
      onTab={setTab}
      extra={{ tabs: CLIP, content: { clip: <ClipTab id={id} /> } }}
      director={<Director id={id} />}
      preview={(open) =>
        open === 'clip' ? null : (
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
        )
      }
      footer={<H3Receives id={id} />}
    />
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
