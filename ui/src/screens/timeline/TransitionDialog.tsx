/** The transition after a frame: a film effect between two scenes, or a join made by H3 inside one clip. */
import { useState } from 'react';
import { Button, Dialog, NumberField, Segmented, Select, TextAreaField } from '../../components';
import { chooseTransition, FX_CHOICES, joinSpan, nextSceneNumber, sceneNumber, type TransitionChoice } from '../../lib/flow';
import { useFilmActions, useFilmStore } from '../../state';
import type { Project } from '../../model';
import { filmOf } from './flow';

type Mode = 'fx' | 'h3';

interface Start {
  mode: Mode;
  kind: string;
  len: number;
  text: string;
  title: string;
  note: string;
}

/** What the dialog shows when it opens. It is read once, so that the dialog draws nothing else. */
function startOf(p: Project, frame: number): Start {
  const film = filmOf(p);
  const f = film.frames.find((x) => x.id === frame);
  if (!f) throw new Error(`No frame ${frame}`);
  const scene = film.scenes.find((s) => s.id === f.sc);
  const join = film.joins[frame];
  const span = joinSpan(film, f);
  const toScene = nextSceneNumber(film, f);
  const title = toScene
    ? `From scene ${sceneNumber(film, scene!)} to scene ${toScene}`
    : `Between frame ${span.firstFrame} and ${span.firstFrame + 1}`;
  const note = join
    ? `Frames ${span.firstFrame} to ${span.lastFrame} become one clip of ${span.seconds} s, which has to be rendered.`
    : 'Made when the film is joined, so no clip is rendered again. Dissolve and wipe show both scenes at once, which makes the film that much shorter.';
  return {
    mode: join ? 'h3' : 'fx',
    kind: scene?.out?.k ?? '',
    len: join?.len ?? scene?.out?.len ?? 1,
    text: join?.text ?? '',
    title,
    note,
  };
}

export function TransitionDialog({ frame, onClose }: { frame: number; onClose: () => void }) {
  const film = useFilmActions();
  const store = useFilmStore();
  const [start] = useState(() => startOf(store.get().project, frame));
  const [mode, setMode] = useState<Mode>(start.mode);
  const [kind, setKind] = useState(start.kind);
  const [len, setLen] = useState<number | ''>(start.len);
  const [text, setText] = useState(start.text);

  const save = () => {
    const choice: TransitionChoice = mode === 'fx' ? { mode, kind, len: len === '' ? 1 : len } : { mode, text, len: len === '' ? 1 : len };
    film.setTransition(frame, chooseTransition(choice));
    onClose();
  };

  return (
    <Dialog open onClose={onClose} title={start.title}>
      <Segmented
        label="Transition"
        segments={[
          { id: 'fx', label: 'Film effect' },
          { id: 'h3', label: 'Made by H3' },
        ]}
        value={mode}
        onChange={(v) => setMode(v as Mode)}
      />
      {mode === 'fx' ? (
        <Select
          options={FX_CHOICES.map(([value, label]) => ({ value, label }))}
          value={kind}
          onChange={setKind}
        />
      ) : (
        <TextAreaField label="How does it get to the next scene?" value={text} onChange={setText} />
      )}
      <NumberField label="Length, in seconds" unit="s" value={len} onChange={setLen} min={0.2} max={mode === 'fx' ? 5 : 15} step={0.1} />
      <p className="tw:text-sm tw:text-dim">{start.note}</p>
      <div className="tw:flex tw:justify-end tw:gap-8">
        <Button variant="plain" onClick={onClose}>Cancel</Button>
        <Button variant="go" onClick={save} data-a="setout">Save</Button>
      </div>
    </Dialog>
  );
}
